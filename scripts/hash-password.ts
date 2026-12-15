// Usage: npm run auth:hash -- 'your password'
// Prints a bcrypt hash for ADMIN_PASSWORD_HASH. The password is not stored.
import bcrypt from "bcryptjs";

const password = process.argv[2];
if (!password || password.length < 12) {
  console.error("Give a password of at least 12 characters.");
  process.exit(1);
}
console.log(await bcrypt.hash(password, 12));
