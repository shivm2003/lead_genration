import * as FileSystem from 'expo-file-system/legacy';

const DRAFT_PATH = `${FileSystem.documentDirectory}loan_application_draft.json`;

export async function saveLoanDraft(draft) {
  try {
    await FileSystem.writeAsStringAsync(DRAFT_PATH, JSON.stringify({ ...draft, savedAt: Date.now() }));
  } catch {
    // ignore storage failures
  }
}

export async function loadLoanDraft() {
  try {
    const info = await FileSystem.getInfoAsync(DRAFT_PATH);
    if (!info.exists) return null;
    const raw = await FileSystem.readAsStringAsync(DRAFT_PATH);
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function clearLoanDraft() {
  try {
    await FileSystem.deleteAsync(DRAFT_PATH, { idempotent: true });
  } catch {
    // ignore
  }
}

