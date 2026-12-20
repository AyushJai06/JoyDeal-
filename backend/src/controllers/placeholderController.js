function notImplemented(moduleName) {
  return (_req, res) => {
    res.status(501).json({
      success: false,
      code: 'NOT_IMPLEMENTED',
      module: moduleName,
      message: `The ${moduleName} API module is scaffolded as a foundation placeholder and is not yet implemented.`,
    });
  };
}

module.exports = { notImplemented };
