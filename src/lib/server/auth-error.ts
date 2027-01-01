/**
 * "Who are you?" lives on its own so the mobile session code can throw it
 * without pulling the NextAuth module into a test or a plain script.
 */
export class Unauthorized extends Error {
  constructor(message = "Sign in to continue.") {
    super(message);
    this.name = "Unauthorized";
  }
}
