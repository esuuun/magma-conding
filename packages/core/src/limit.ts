import { Post, PostCheck, PostState, RouteLimitResult } from './types.js';

export function namobjMatchesVolcano(namobj: string | null | undefined, volcanoName: string): boolean {
  if (!namobj || !volcanoName) return false;
  const a = namobj.toLowerCase().replace(/^g\.?\s*|^gunung\s+/i, '').trim();
  const b = volcanoName.toLowerCase().replace(/^g\.?\s*|^gunung\s+/i, '').trim();
  return a === b || a.includes(b) || b.includes(a);
}

export function evaluatePostState(
  postCheck: Pick<PostCheck, 'krb' | 'krb_volcano' | 'ga_flag'> | null | undefined,
  volcanoName: string
): PostState {
  if (!postCheck) return 'unchecked';
  if (postCheck.krb === null && postCheck.ga_flag === null) return 'unchecked';

  const ga = postCheck.ga_flag;
  const krbFlag =
    postCheck.krb === 3 && namobjMatchesVolcano(postCheck.krb_volcano, volcanoName);
  const flagged = ga === true || (ga === null && krbFlag);
  return flagged ? 'flagged' : 'unflagged';
}

export function computeRouteLimit(
  postsOrderedBySeq: Post[],
  checksByPostId: Map<string, PostCheck>,
  volcanoName: string
): RouteLimitResult {
  if (postsOrderedBySeq.length === 0) {
    return { layer: 2, limit_post_id: null, first_flag_post_id: null };
  }

  const states = postsOrderedBySeq.map((p) => {
    const chk = checksByPostId.get(p.id);
    return {
      post: p,
      state: chk ? chk.state : evaluatePostState(chk, volcanoName),
      // krb 0 = checked and outside every KRB zone; it is not hazard data by itself
      hasKrb: Boolean(chk && chk.krb !== null && chk.krb > 0),
    };
  });

  const allUnchecked = states.every((s) => s.state === 'unchecked');
  const anyKrbData = states.some((s) => s.hasKrb);

  if (allUnchecked || !anyKrbData) {
    return { layer: 2, limit_post_id: null, first_flag_post_id: null };
  }

  let firstFlagIdx = -1;
  for (let i = 1; i < states.length; i++) {
    if (states[i].state === 'flagged' || states[i].state === 'unchecked') {
      firstFlagIdx = i;
      break;
    }
  }

  if (firstFlagIdx === -1) {
    return {
      layer: 1,
      limit_post_id: postsOrderedBySeq[postsOrderedBySeq.length - 1].id,
      first_flag_post_id: null,
    };
  }

  return {
    layer: 1,
    limit_post_id: postsOrderedBySeq[firstFlagIdx - 1].id,
    first_flag_post_id: postsOrderedBySeq[firstFlagIdx].id,
  };
}
