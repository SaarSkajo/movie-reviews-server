import { initApp } from './server';

// Entry point: build the app and start listening. DB connection is added in the first feature.
const port = Number(process.env.PORT ?? 3000);

initApp()
  .then((app) => {
    app.listen(port, () => {
      console.info(`Server listening on http://localhost:${String(port)}`);
    });
  })
  .catch((error: unknown) => {
    console.error('Failed to start server', error);
    process.exit(1);
  });
