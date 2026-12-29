/** Every failed login shows `incorrect`, whatever the reason. */
export const messages = {
  incorrect: "Incorrect details. Check them and try again.",
  wait: "Too many attempts. Wait 15 minutes, then try again.",
  unavailable: "Login is not available right now. Try again later.",
  wrongCode: "That code is not correct. Wait for the next code and try again.",
  wrongCurrentPassword: "Your current password is not correct.",
  failed: "Something went wrong, and it may not have been saved. Try again.",
  notLoggedOut: "You are still logged in. Check your connection and try again.",
} as const;
