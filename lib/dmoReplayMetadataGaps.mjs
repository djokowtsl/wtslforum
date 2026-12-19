function cleanText(value) {
  return String(value ?? '').trim();
}

export function getDmoSubmissionMetadataGaps(submission) {
  const gaps = [];
  if (!cleanText(submission?.tournament)) gaps.push('Tournament');
  if (!cleanText(submission?.round_name)) gaps.push('Round');
  if (!cleanText(submission?.player1)) gaps.push('Player 1 name');
  if (!cleanText(submission?.player2)) gaps.push('Player 2 name');
  if (!cleanText(submission?.player1_character)) gaps.push('Player 1 character');
  if (!cleanText(submission?.player2_character)) gaps.push('Player 2 character');
  if (!cleanText(submission?.private_blob_pathname) && !cleanText(submission?.external_url)) {
    gaps.push('Recording file');
  }
  return gaps;
}

export function listIncompleteDmoSubmissions(submissions) {
  if (!Array.isArray(submissions)) return [];
  const incomplete = [];
  for (const submission of submissions) {
    if (!submission || submission.hidden_at) continue;
    const missingFields = getDmoSubmissionMetadataGaps(submission);
    if (missingFields.length > 0) {
      incomplete.push({ submission, missingFields });
    }
  }
  return incomplete;
}
