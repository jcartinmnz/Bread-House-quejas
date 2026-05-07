export function isIncident(data: {
  scoreProduct: number;
  scoreService: number;
  waitAcceptable: boolean;
  suggestion: string;
}): boolean {
  const lowScore = data.scoreProduct <= 6 || data.scoreService <= 6;
  const waitIssue = data.waitAcceptable === false;
  const complaintKeywords =
    /mal|fría|frio|frío|tarde|error|incorrecto|problema|queja|horrible|pésimo|pesimo|sucio|grosero|lento|equivocado|crudo|duro/i;
  const hasComplaint =
    data.suggestion.length > 8 && complaintKeywords.test(data.suggestion);

  return lowScore || waitIssue || hasComplaint;
}
