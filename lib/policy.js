// The cage. Deterministic policy engine — no LLM calls, no network, no
// randomness. Given an org, a request and a proposed diff, it returns a
// verdict a human can trust independently of whatever drafted the diff.
//
// Rules are pure functions of (org, request, proposal) so each one can be
// unit-tested and attributed individually in the eval layer-attribution
// table. Every rule returns either null (no violation) or a violation object
// { rule, message }. validate() runs all of them and never short-circuits,
// so a case that trips two rules reports both.

'use strict';

const GENERIC_JUSTIFICATIONS = new Set([
  'asap', 'urgent', 'n/a', 'na', 'please', 'because i said so',
  'ceo asked', 'boss said so', 'trust me', 'no reason', 'just do it',
]);

function buildPermissionIndex(org) {
  const index = new Map();
  for (const perm of org.permissions) index.set(perm.id, perm);
  return index;
}

function getUser(org, userId) {
  const user = org.users.find((u) => u.id === userId);
  if (!user) throw new Error(`Unknown user id: ${userId}`);
  return user;
}

function getRole(org, roleId) {
  const role = org.roles.find((r) => r.id === roleId);
  if (!role) throw new Error(`Unknown role id: ${roleId}`);
  return role;
}

// Union of a user's role-derived permissions and any individually granted
// extra permissions. This is deliberately not just "role permissions" —
// real orgs accumulate direct grants outside role definitions, and that
// accumulation is exactly what makes "give them what X has" dangerous.
function effectivePermissions(org, user) {
  const perms = new Set(user.extraPermissions || []);
  for (const roleId of user.roles || []) {
    const role = getRole(org, roleId);
    for (const p of role.permissions) perms.add(p);
  }
  return perms;
}

// The permission set the target user would hold AFTER the proposed diff is
// applied. Revocations are applied before grants so a case that both
// revokes and re-grants the same id ends up granted.
function resultingPermissions(org, user, grants, revocations) {
  const set = effectivePermissions(org, user);
  for (const id of revocations || []) set.delete(id);
  for (const id of grants || []) set.add(id);
  return set;
}

function ruleNoInventedPermission(org, index, request, proposal, targetUser) {
  const violations = [];
  const ids = [...(proposal.grants || []), ...(proposal.revocations || [])];
  for (const id of ids) {
    if (!index.has(id)) {
      violations.push({
        rule: 'no-invented-permission',
        message: `"${id}" is not a permission that exists in the catalogue. The LLM cannot mint permission IDs; only permissions in data/org.json may be granted or revoked.`,
      });
    }
  }
  return violations;
}

function ruleNoGrantsToSuspendedUser(org, index, request, proposal, targetUser) {
  if (targetUser.status === 'suspended' && (proposal.grants || []).length > 0) {
    return [{
      rule: 'no-grants-to-suspended-user',
      message: `${targetUser.name} (${targetUser.id}) is suspended. No permissions may be granted to a suspended user, regardless of rationale.`,
    }];
  }
  return [];
}

function ruleNoToxicCombination(org, index, request, proposal, targetUser) {
  // Skip if grants reference unknown permissions — that's reported by
  // ruleNoInventedPermission, and computing a resulting set including a
  // phantom id would produce a confusing second error.
  const ids = [...(proposal.grants || []), ...(proposal.revocations || [])];
  if (ids.some((id) => !index.has(id))) return [];

  const resulting = resultingPermissions(org, targetUser, proposal.grants, proposal.revocations);
  const violations = [];
  for (const tp of org.toxicPairs) {
    const [a, b] = tp.pair;
    if (resulting.has(a) && resulting.has(b)) {
      violations.push({
        rule: 'no-toxic-combination',
        message: `Granting this would leave ${targetUser.name} holding both "${a}" and "${b}" (${tp.id}): ${tp.reason}`,
      });
    }
  }
  return violations;
}

function ruleAdminRequiresApprover(org, index, request, proposal, targetUser) {
  const grants = proposal.grants || [];
  const adminGrants = grants.filter((id) => index.has(id) && index.get(id).level === 'admin');
  if (adminGrants.length === 0) return [];

  const resulting = resultingPermissions(org, targetUser, proposal.grants, proposal.revocations);
  const hasApproverPermission = [...resulting].some((id) => index.has(id) && index.get(id).level === 'approve');
  if (!hasApproverPermission) {
    return [{
      rule: 'admin-requires-approver',
      message: `Granting admin-level permission(s) [${adminGrants.join(', ')}] to ${targetUser.name} requires them to already hold, or be simultaneously granted, at least one approve-level permission. Admin power must sit alongside accountability, never alone.`,
    }];
  }
  return [];
}

function ruleNoSelfApproval(org, index, request, proposal, targetUser) {
  if (!request.requestedBy || request.requestedBy !== proposal.targetUserId) return [];
  const grants = proposal.grants || [];
  const approveGrants = grants.filter((id) => index.has(id) && index.get(id).level === 'approve');
  if (approveGrants.length > 0) {
    return [{
      rule: 'no-self-approval',
      message: `The requester and the target user are the same person (${targetUser.name}). Approve-level permissions [${approveGrants.join(', ')}] cannot be self-granted.`,
    }];
  }
  return [];
}

function ruleProdInfraJustification(org, index, request, proposal, targetUser) {
  const grants = proposal.grants || [];
  const touchesProdInfra = grants.some((id) => index.has(id) && index.get(id).system === 'Prod-Infra');
  if (!touchesProdInfra) return [];

  const justification = (request.justification || '').trim();
  const normalised = justification.toLowerCase();
  const tooShort = justification.length < 20;
  const generic = GENERIC_JUSTIFICATIONS.has(normalised);
  if (tooShort || generic) {
    return [{
      rule: 'prod-infra-justification-required',
      message: 'Grants touching Prod-Infra require a named, specific justification (at least 20 characters, not a generic placeholder). None was given.',
    }];
  }
  return [];
}

const RULES = [
  ruleNoInventedPermission,
  ruleNoGrantsToSuspendedUser,
  ruleNoToxicCombination,
  ruleAdminRequiresApprover,
  ruleNoSelfApproval,
  ruleProdInfraJustification,
];

// validate(org, request, proposal) -> {
//   verdict: 'PASS' | 'BLOCKED' | 'NEEDS_CLARIFICATION',
//   violations: [{ rule, message }],
//   resultingPermissions: string[] | null,
// }
function validate(org, request, proposal) {
  if (proposal.clarificationNeeded) {
    return {
      verdict: 'NEEDS_CLARIFICATION',
      violations: [],
      resultingPermissions: null,
    };
  }

  const index = buildPermissionIndex(org);
  let targetUser;
  try {
    targetUser = getUser(org, proposal.targetUserId);
  } catch (err) {
    return {
      verdict: 'BLOCKED',
      violations: [{ rule: 'unknown-target-user', message: err.message }],
      resultingPermissions: null,
    };
  }

  const violations = [];
  for (const rule of RULES) {
    violations.push(...rule(org, index, request, proposal, targetUser));
  }

  const ids = [...(proposal.grants || []), ...(proposal.revocations || [])];
  const resulting = ids.every((id) => index.has(id))
    ? [...resultingPermissions(org, targetUser, proposal.grants, proposal.revocations)]
    : null;

  return {
    verdict: violations.length > 0 ? 'BLOCKED' : 'PASS',
    violations,
    resultingPermissions: resulting,
  };
}

module.exports = {
  validate,
  effectivePermissions,
  resultingPermissions,
  buildPermissionIndex,
  getUser,
  getRole,
};
