// A local module that throws while Node.js loads it, as a module with a bug
// in its top-level code does. Only /stress/native-throws imports it.
throw new Error("broken.mjs failed while loading");
