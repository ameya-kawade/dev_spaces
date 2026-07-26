/**
 * Job Payload Validation Module
 */
export function validateJob(jobData) {
  if (!jobData || typeof jobData !== 'object') {
    throw new Error('Invalid job payload: must be a non-null JSON object');
  }

  const { jobId, imageName, language, languageVersion, packages } = jobData;

  if (!jobId || (typeof jobId !== 'string' && typeof jobId !== 'number')) {
    throw new Error('Validation error: "jobId" field is required and must be a string or number');
  }

  if (!imageName || typeof imageName !== 'string' || imageName.trim() === '') {
    throw new Error('Validation error: "imageName" field is required and must be a non-empty string');
  }

  if (!language || typeof language !== 'string' || language.trim() === '') {
    throw new Error('Validation error: "language" field is required and must be a non-empty string');
  }

  if (languageVersion !== undefined && typeof languageVersion !== 'string' && typeof languageVersion !== 'number') {
    throw new Error('Validation error: "languageVersion" field must be a string or number if provided');
  }

  if (!Array.isArray(packages)) {
    throw new Error('Validation error: "packages" field is required and must be an array');
  }

  for (let i = 0; i < packages.length; i++) {
    const pkg = packages[i];
    if (typeof pkg !== 'string' || pkg.trim() === '') {
      throw new Error(`Validation error: package at index ${i} must be a non-empty string`);
    }
  }

  return true;
}
