// Settings shared by every function. Imported FIRST by index.js and worlds-api.js: ES modules run their imports
// before their own code, so a setGlobalOptions call placed in index.js itself would come too late for functions
// defined in imported files, which would then be deployed to the default region (us-central1).
import { setGlobalOptions } from 'firebase-functions/v2';

// Must match the location of your Cloud Firestore database: Firebase console → Firestore Database → the
// "Location" shown on the Databases tab. "nam5" (United States) → us-central1, "eur3" (Europe) → europe-west1.
// Also FUNCTIONS_REGION in public/online.js.
export const REGION = 'me-central1';
setGlobalOptions({ region: REGION, maxInstances: 5 });
