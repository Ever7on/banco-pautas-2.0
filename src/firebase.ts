import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const configuredAuthDomain =
  (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() || '';

export const isSameOriginAuthActive =
  typeof window !== 'undefined' &&
  Boolean(configuredAuthDomain) &&
  window.location.hostname.toLowerCase() === configuredAuthDomain.toLowerCase();

const runtimeFirebaseConfig = isSameOriginAuthActive
  ? { ...firebaseConfig, authDomain: configuredAuthDomain }
  : firebaseConfig;

const app = initializeApp(runtimeFirebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAPPED_ADMIN_EMAIL = 'spaik05.ferreira@gmail.com';

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|TikTok|Snapchat|LinkedInApp|GSA\//i.test(
    ua,
  );
}

export async function signInWithGoogle(): Promise<User | null> {
  // Inicia o popup imediatamente para preservar o gesto do usuário no navegador.
  const popupPromise = signInWithPopup(auth, googleProvider);
  try {
    const result = await popupPromise;
    return result.user;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    // Somente faz fallback automático para redirecionamento quando o authDomain
    // estiver no mesmo domínio (proxy /__/auth/*), evitando perda de sessão por
    // bloqueio de cookies/armazenamento de terceiros em Chrome/Safari.
    if (
      code === 'auth/popup-blocked' &&
      isSameOriginAuthActive &&
      !isEmbeddedIframe() &&
      !isInAppBrowser()
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function resolveGoogleRedirectResult(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  return result?.user ?? null;
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<User> {
  const result = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password,
  );
  const cleanName = name.trim();
  if (cleanName) {
    await updateProfile(result.user, { displayName: cleanName });
  }
  await sendEmailVerification(result.user);
  return result.user;
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function resetPasswordByEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function getAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  const host =
    typeof window !== 'undefined' ? window.location.hostname : 'este domínio';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `O domínio "${host}" ainda não está autorizado no Firebase. Adicione-o em Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/popup-blocked':
      if (isInAppBrowser()) {
        return 'O login do Google é bloqueado dentro de navegadores de aplicativos (como WhatsApp ou Instagram). Toque no menu (⋮) para abrir no Chrome/Safari ou entre com e-mail e senha abaixo.';
      }
      if (isEmbeddedIframe()) {
        return 'O navegador bloqueou a janela do Google dentro desta visualização. Abra o portal em uma nova aba, permita pop-ups ou entre com e-mail e senha abaixo.';
      }
      return `O navegador bloqueou a janela de login do Google em "${host}". Permita pop-ups para esse endereço, desative bloqueadores de anúncios/extensões e recarregue a página (F5) — ou use e-mail e senha abaixo.`;
    case 'auth/web-storage-unsupported':
      return 'Este navegador bloqueou o armazenamento necessário para concluir o login do Google. Ative os cookies ou use a opção de e-mail e senha abaixo.';
    case 'auth/operation-not-allowed':
      return 'O login por e-mail e senha ainda não foi ativado no Firebase Console (Authentication → Sign-in method → Email/Password).';
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado. Use a aba "Entrar" ou clique em "Esqueci minha senha".';
    case 'auth/invalid-email':
      return 'Informe um endereço de e-mail válido.';
    case 'auth/weak-password':
      return 'A senha deve ter pelo menos 6 caracteres.';
    case 'auth/account-exists-with-different-credential':
      return 'Este e-mail já está vinculado a outro método de login (como Google). Clique em "Continuar com Google" ou use "Esqueci minha senha".';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos. Se esta conta foi criada com o Google, clique em "Continuar com Google" ou use "Esqueci minha senha" para definir uma senha.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos antes de tentar novamente.';
    default:
      return `Não foi possível concluir a autenticação${code ? ` (${code})` : ''}. Tente novamente.`;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Verifique a configuração do Firebase: o cliente está offline.');
    }
  }
}

void testConnection();
