import { apiUrl } from "./environment";
import { currentSession } from "./riderAuth";
import { sessionStorage } from "./sessionStorage";

export interface QueuedExpensePayload {
  id: string;
  rideId: string;
  title: string;
  amount: number;
  currency: string;
  category: string;
  paidByUserId: string;
  splitMode: "equal" | "custom";
  splits: { userId: string; amount: number }[];
  date: string;
  receiptUri: string | null;
  receiptMime: string | null;
  queuedAt: string;
}

const QUEUE_KEY = "motosync.offline_expense_queue";

export async function getExpenseQueue(): Promise<QueuedExpensePayload[]> {
  try {
    const raw = await sessionStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function enqueueOfflineExpense(
  payload: Omit<QueuedExpensePayload, "id" | "queuedAt">,
): Promise<QueuedExpensePayload[]> {
  const existing = await getExpenseQueue();
  const next = [
    ...existing,
    {
      ...payload,
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      queuedAt: new Date().toISOString(),
    },
  ];
  await sessionStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  return next;
}

export async function submitExpenseToApi(
  payload: Omit<QueuedExpensePayload, "id" | "queuedAt">,
): Promise<void> {
  const token = currentSession()?.accessToken;
  if (!token) throw new Error("Sign in to save expenses.");

  let receiptUrl: string | null = null;
  if (payload.receiptUri) {
    const form = new FormData();
    form.append("file", {
      uri: payload.receiptUri,
      name: `receipt_${Date.now()}.jpg`,
      type: payload.receiptMime || "image/jpeg",
    } as any);
    const upRes = await fetch(apiUrl("uploads/receipt"), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    if (!upRes.ok) throw new Error("Receipt upload failed. Retry the expense.");
    if (upRes.ok) {
      const upJson = await upRes.json().catch(() => null);
      if (!upJson?.path) throw new Error("Receipt upload did not return a path.");
      receiptUrl = "private-receipt:" + upJson.path;
    }
  }

  const res = await fetch(apiUrl("expenses"), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      rideId: payload.rideId,
      title: payload.title,
      amount: payload.amount,
      currency: payload.currency,
      category: payload.category,
      paidByUserId: payload.paidByUserId,
      splitMode: payload.splitMode,
      splits: payload.splits,
      date: payload.date,
      receiptUrl,
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    throw new Error(err?.message || `Save failed (${res.status})`);
  }
}

export async function flushOfflineExpenseQueue(): Promise<{
  flushed: number;
  remaining: QueuedExpensePayload[];
}> {
  const queue = await getExpenseQueue();
  if (!queue.length) return { flushed: 0, remaining: [] };

  const remaining: QueuedExpensePayload[] = [];
  let flushed = 0;

  for (const item of queue) {
    try {
      await submitExpenseToApi(item);
      flushed += 1;
    } catch {
      remaining.push(item);
    }
  }

  await sessionStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  return { flushed, remaining };
}
