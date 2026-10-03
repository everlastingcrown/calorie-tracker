// Enable React's test APIs independently of the environment under test.
// These development bundles have a NODE_ENV guard around their entire exports.
module.exports = {
  process(source) {
    return {
      code: source.replace(/process\.env\.NODE_ENV/g, "'development'"),
    };
  },
};
