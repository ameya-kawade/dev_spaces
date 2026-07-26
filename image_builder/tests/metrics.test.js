import test from 'node:test';
import assert from 'node:assert';
import { metrics } from '../src/metrics.js';

test('Metrics - updates counter states correctly', () => {
  // Initial state checked (activeJobs could be initialized/mutated)
  const initial = metrics.getSnapshot();
  
  metrics.jobStarted();
  const started = metrics.getSnapshot();
  assert.equal(started.activeJobs, initial.activeJobs + 1);
  assert.equal(started.processedJobs, initial.processedJobs + 1);

  metrics.jobCompleted();
  const completed = metrics.getSnapshot();
  assert.equal(completed.activeJobs, initial.activeJobs);
  assert.equal(completed.completedJobs, initial.completedJobs + 1);

  metrics.jobStarted();
  metrics.jobFailed();
  const failed = metrics.getSnapshot();
  assert.equal(failed.failedJobs, initial.failedJobs + 1);
});
