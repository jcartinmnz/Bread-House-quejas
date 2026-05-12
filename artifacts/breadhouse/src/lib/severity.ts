export function getSeverityColor(scoreProduct: number, scoreService: number): string {
  const avg = (scoreProduct + scoreService) / 2;
  if (avg <= 4.9) return "#E5534B";
  if (avg <= 6.4) return "#F0C040";
  if (avg <= 7.9) return "#C9A227";
  return "#4CAF7D";
}

export function getSeverityBg(scoreProduct: number, scoreService: number): string {
  const avg = (scoreProduct + scoreService) / 2;
  if (avg <= 4.9) return "#E5534B20";
  if (avg <= 6.4) return "#F0C04020";
  if (avg <= 7.9) return "#C9A22720";
  return "#4CAF7D20";
}

export function formatTimeAgo(date: string | Date): string {
  const now = new Date();
  const then = new Date(date);
  const diffMs = now.getTime() - then.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Ahora";
  if (diffMins < 60) return `${diffMins} min`;
  const hrs = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}
