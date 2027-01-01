module.exports = {
  // Files and folders that must not end up in the zip
  ignoreFiles: [
    "docs",
    "AMO-listing.md",
    "README.md",
    ".github",
    ".gitignore",
    "web-ext-config.cjs",
  ],
  build: {
    overwriteDest: true,
  },
};
