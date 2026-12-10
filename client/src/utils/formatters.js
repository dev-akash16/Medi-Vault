export const formatDoctorName = (name, fallback = 'Physician') => {
  const clean = (name || '').trim();
  if (!clean) return `Dr. ${fallback}`;
  return /^dr\.?\s/i.test(clean) ? clean : `Dr. ${clean}`;
};
