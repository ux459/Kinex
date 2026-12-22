export class KinexError extends Error {
  constructor(message, options = {}) {
    super(message, options);
    this.name = "KinexError";
  }
}
