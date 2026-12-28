import { initApp } from './server';

// Entry point: build the app (which connects to MongoDB) and start listening.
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
