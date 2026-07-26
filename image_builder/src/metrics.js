/**
 * In-memory Metrics Collector for Image Builder Worker MVP
 */
class MetricsCollector {
  constructor() {
    this.processedJobs = 0;
    this.completedJobs = 0;
    this.failedJobs = 0;
    this.activeJobs = 0;
    this.workerStatus = 'stopped';
    this.startTime = Date.now();
  }

  setWorkerStatus(status) {
    this.workerStatus = status;
  }

  jobStarted() {
    this.activeJobs += 1;
    this.processedJobs += 1;
  }

  jobCompleted() {
    if (this.activeJobs > 0) {
      this.activeJobs -= 1;
    }
    this.completedJobs += 1;
  }

  jobFailed() {
    if (this.activeJobs > 0) {
      this.activeJobs -= 1;
    }
    this.failedJobs += 1;
  }

  getSnapshot() {
    return {
      processedJobs: this.processedJobs,
      completedJobs: this.completedJobs,
      failedJobs: this.failedJobs,
      activeJobs: this.activeJobs,
      workerStatus: this.workerStatus,
      uptimeSeconds: Math.floor((Date.now() - this.startTime) / 1000)
    };
  }
}

export const metrics = new MetricsCollector();
