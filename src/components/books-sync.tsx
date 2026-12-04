import { useEffect } from "react";
import { toast } from "sonner";
import { booksFingerprint, type BooksSnapshot } from "@/lib/backup";
import { isDesktopApp } from "@/lib/desktop";
import { saveStillCurrent } from "@/lib/billing-allowlist";
import { setSaveStatus } from "@/lib/save-status";
import { booksLoad, booksSave } from "@/lib/staff-accounts";
import { useBillingStore, useHasHydrated } from "@/lib/store";

function snapshot(): BooksSnapshot {
  const s = useBillingStore.getState();
  return {
    company: s.company,
    products: s.products,
    parties: s.parties,
    invoices: s.invoices,
    purchases: s.purchases,
    purchaseOrders: s.purchaseOrders,
    purchaseReturns: s.purchaseReturns ?? [],
    quotes: s.quotes,
    creditNotes: s.creditNotes,
    payments: s.payments,
    adjustments: s.adjustments,
    openingDues: s.openingDues,
    expenses: s.expenses,
    deposits: s.deposits,
    employees: s.employees,
    salaryPays: s.salaryPays,
    bin: s.bin,
  };
}

function entryMark(books: BooksSnapshot): string {
  return JSON.stringify([
    books.invoices,
    books.purchases,
    books.purchaseOrders,
    books.purchaseReturns ?? [],
    books.quotes,
    books.creditNotes,
    books.payments,
    books.adjustments ?? [],
    books.openingDues ?? [],
    books.expenses ?? [],
    books.deposits ?? [],
    books.employees ?? [],
    books.salaryPays ?? [],
  ]);
}

function count(list: { length: number } | undefined): number {
  return list?.length ?? 0;
}

function hasWork(books: BooksSnapshot): boolean {
  return (
    count(books.invoices) + count(books.products) + count(books.parties) +
    count(books.purchases) + count(books.purchaseOrders) + count(books.purchaseReturns) + count(books.quotes) +
    count(books.creditNotes) + count(books.payments) + count(books.adjustments) +
    count(books.openingDues) + count(books.expenses) + count(books.deposits) + count(books.bin) > 0
  );
}

/** Persist the latest books snapshot to Neon without allowing stale saves to win. */
export function BooksSync() {
  const hydrated = useHasHydrated();

  useEffect(() => {
    if (!hydrated || isDesktopApp) return;
    let stop = false;
    let dirty = false;
    let applying = false;
    let initialized = false;
    let lastFp = "";
    let lastEntry = "";
    let lastUpdated: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let saveChain: Promise<void> = Promise.resolve();
    let changeVersion = 0;
    let retryCount = 0;

    const report = (message: string, error?: unknown) => {
      console.error(`[Hysiac books sync] ${message}`, error ?? "");
      const text = error instanceof Error ? error.message : message;
      setSaveStatus({ status: "failed", message: text, updatedAt: lastUpdated });
      toast.error("Not saved. The books will try again.", { id: "books-save" });
    };

    const markSaving = () => setSaveStatus({ status: "saving", message: "Saving…", updatedAt: lastUpdated });
    const markSaved = (updatedAt: string | null) => setSaveStatus({ status: "saved", message: "Saved", updatedAt });

    const apply = (books: BooksSnapshot, updatedAt: string | null) => {
      applying = true;
      try {
        useBillingStore.getState().replaceAll(books);
        lastFp = booksFingerprint(snapshot());
        lastEntry = entryMark(snapshot());
        lastUpdated = updatedAt;
        dirty = false;
      } finally {
        applying = false;
      }
    };

    const saveLatest = () => {
      saveChain = saveChain.then(async () => {
        if (stop || applying || !dirty) return;
        const versionAtStart = changeVersion;
        const books = snapshot();
        const fp = booksFingerprint(books);
        const mark = entryMark(books);
        if (fp === lastFp) {
          if (versionAtStart === changeVersion) dirty = false;
          return;
        }
        markSaving();
        try {
          const result = await booksSave({
            data: { json: JSON.stringify(books), backup: mark !== lastEntry, baseUpdatedAt: lastUpdated ?? "" },
          });
          if (stop) return;
          if (!result.ok) {
            report(`Save rejected by server: ${result.error}`);
            dirty = true;
            retryCount += 1;
            queueSave(Math.min(1000 * 2 ** Math.min(retryCount, 5), 30000));
            return;
          }
          retryCount = 0;
          if (result.merged) {
            const parsed = JSON.parse(result.merged) as BooksSnapshot;
            apply(parsed, result.updatedAt);
            dirty = versionAtStart !== changeVersion;
            if (dirty) {
              setSaveStatus({ status: "saving", message: "Saving…", updatedAt: result.updatedAt });
              queueSave(0);
            } else {
              markSaved(result.updatedAt);
            }
            return;
          }
          lastFp = fp;
          if (mark !== lastEntry) lastEntry = mark;
          lastUpdated = result.updatedAt;
          const current = saveStillCurrent(versionAtStart, changeVersion, fp, booksFingerprint(snapshot()));
          dirty = !current;
          if (dirty) {
            setSaveStatus({ status: "saving", message: "Saving…", updatedAt: result.updatedAt });
            queueSave(0);
          } else {
            markSaved(result.updatedAt);
          }
        } catch (error) {
          report("Save request failed", error);
          dirty = true;
          retryCount += 1;
          queueSave(Math.min(1000 * 2 ** Math.min(retryCount, 5), 30000));
        }
      }).catch((error) => report("Unexpected save queue error", error));
    };

    const queueSave = (delay = 800) => {
      if (stop) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => saveLatest(), delay);
    };

    const pull = async () => {
      if (stop || !initialized || dirty || applying) return;
      try {
        const remote = await booksLoad();
        if (stop || !remote.ok || !remote.books) {
          if (!stop && !remote.ok) report(`Load rejected by server: ${remote.error}`);
          return;
        }
        // Never replace local state if any local change occurred during the request.
        if (dirty) return;
        if (remote.updatedAt !== lastUpdated) apply(remote.books as BooksSnapshot, remote.updatedAt);
      } catch (error) {
        report("Load request failed", error);
      }
    };

    const unsub = useBillingStore.subscribe(() => {
      if (applying) return;
      changeVersion += 1;
      dirty = true;
      setSaveStatus({ status: "saving", message: "Saving…", updatedAt: lastUpdated });
      queueSave(800);
    });

    void (async () => {
      const versionBeforeLoad = changeVersion;
      try {
        const remote = await booksLoad();
        if (stop) return;
        if (!remote.ok) {
          report(`Initial load rejected by server: ${remote.error}`);
          initialized = true;
          // Preserve current state and attempt to persist it instead of silently losing changes.
          if (hasWork(snapshot())) {
            lastEntry = entryMark(snapshot());
            dirty = true;
            queueSave(0);
          }
          return;
        }
        initialized = true;
        if (changeVersion !== versionBeforeLoad || dirty) {
          // The user changed local data while the initial request was pending; save it, don't overwrite it.
          if (hasWork(snapshot())) {
            dirty = true;
            queueSave(0);
          }
          return;
        }
        if (remote.books) {
          apply(remote.books as BooksSnapshot, remote.updatedAt);
        } else if (hasWork(snapshot())) {
          lastEntry = entryMark(snapshot());
          dirty = true;
          queueSave(0);
        } else {
          lastFp = booksFingerprint(snapshot());
          lastEntry = entryMark(snapshot());
        }
      } catch (error) {
        report("Initial load failed", error);
        initialized = true;
        if (hasWork(snapshot())) {
          lastEntry = entryMark(snapshot());
          dirty = true;
          queueSave(0);
        }
      }
    })();

    const poll = setInterval(() => void pull(), 12000);
    const onFocus = () => {
      if (dirty) queueSave(0);
      else void pull();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden" && dirty) queueSave(0);
    };
    let flushPatched = false;
    const onPageHide = () => {
      if (timer) clearTimeout(timer);
      if (!dirty) return;
      if (!flushPatched) {
        flushPatched = true;
        const original = window.fetch.bind(window);
        window.fetch = (input, init) => {
          const body = init?.body;
          const size = typeof body === "string" ? body.length : 0;
          if (size > 0 && size < 60_000) return original(input, { ...init, keepalive: true });
          return original(input, init);
        };
      }
      saveLatest();
    };
    const onRestore = (event: Event) => {
      const detail = (event as CustomEvent<{ books: BooksSnapshot; updatedAt: string | null }>).detail;
      if (!detail?.books) return;
      event.preventDefault();
      apply(detail.books, detail.updatedAt);
      // The restored copy must replace the live Neon row, or the next refresh puts the old books back.
      lastFp = "";
      dirty = true;
      changeVersion += 1;
      queueSave(0);
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      stop = true;
      unsub();
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("hysiac-restore-books", onRestore);
      window.removeEventListener("beforeunload", onLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [hydrated]);

  return null;
}
