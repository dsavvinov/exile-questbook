/**
 * Runs an async job one at a time and folds requests together: a request made while the job
 * is running causes exactly one more run after it, however many requests arrive. Every
 * caller's promise resolves after a run that started after their request.
 */
export class CoalescingTask {
  private running: Promise<void> | null = null;
  private requestedAgain = false;

  constructor(private readonly job: () => Promise<void>) {}

  run(): Promise<void> {
    if (this.running) {
      this.requestedAgain = true;
      return this.running;
    }
    this.running = (async () => {
      try {
        do {
          this.requestedAgain = false;
          await this.job();
        } while (this.requestedAgain);
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }
}
