import { deleteApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage, type Storage } from "firebase-admin/storage";
import {
  applyFirebaseEmulatorEnv,
  type RuntimeConfig
} from "../config/runtime-config.js";

export type AdminStorageBucket = ReturnType<Storage["bucket"]>;

export interface FirebaseAdminContext {
  readonly app: App;
  readonly auth: Auth;
  readonly firestore: Firestore;
  readonly storage: Storage;
  readonly bucket: AdminStorageBucket;
  dispose(): Promise<void>;
}

/**
 * Initializes a scoped Firebase Admin SDK context.
 * When `config.firebase.useEmulators` is true, configures the standard emulator environment
 * variables and initializes without requiring cloud service-account credentials.
 */
export function createFirebaseAdminContext(
  config: RuntimeConfig,
  appName = "artforge-backend"
): FirebaseAdminContext {
  if (config.firebase.useEmulators) {
    applyFirebaseEmulatorEnv(config);
  }

  const existing = getApps().find((candidate) => candidate.name === appName);
  const app =
    existing ??
    initializeApp(
      {
        projectId: config.firebase.projectId,
        storageBucket: config.firebase.storageBucket
      },
      appName
    );

  const auth = getAuth(app);
  const firestore = getFirestore(app);
  const storage = getStorage(app);
  const bucket = storage.bucket(config.firebase.storageBucket);

  return {
    app,
    auth,
    firestore,
    storage,
    bucket,
    async dispose() {
      await deleteApp(app);
    }
  };
}
