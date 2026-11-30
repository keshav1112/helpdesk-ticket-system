import globalSetup from "./global-setup";

// Create/reset the e2e test database without running any tests.
await globalSetup();
console.log("Test database reset.");
