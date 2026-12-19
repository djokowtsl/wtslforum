export interface DmoSubmissionGapCandidate {
  tournament?: string | null;
  round_name?: string | null;
  player1?: string | null;
  player2?: string | null;
  player1_character?: string | null;
  player2_character?: string | null;
  private_blob_pathname?: string | null;
  external_url?: string | null;
  hidden_at?: string | Date | null;
}

export interface IncompleteDmoSubmission<T extends DmoSubmissionGapCandidate = DmoSubmissionGapCandidate> {
  submission: T;
  missingFields: string[];
}

export function getDmoSubmissionMetadataGaps(submission: DmoSubmissionGapCandidate | null | undefined): string[];

export function listIncompleteDmoSubmissions<T extends DmoSubmissionGapCandidate>(
  submissions: readonly T[] | null | undefined,
): IncompleteDmoSubmission<T>[];
