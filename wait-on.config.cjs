const apiPort = Number(process.env.API_PORT) || 3001;

module.exports = {
  resources: [`http-get://localhost:${apiPort}/api/version`],
};
