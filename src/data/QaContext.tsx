import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { qaItems as sampleQaItems } from './sample';
import type { QaItem } from '../types';

interface QaStoreValue {
  items: QaItem[];
  createQuestion: (question: string) => void;
  updateQuestion: (id: string, question: string) => void;
  deleteQuestion: (id: string) => void;
}

const QaContext = createContext<QaStoreValue | undefined>(undefined);

function formatCreatedAt(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function QaProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<QaItem[]>(sampleQaItems);

  const createQuestion = useCallback((question: string) => {
    const now = new Date();
    const newItem: QaItem = {
      id: `qa-${now.getTime()}`,
      authorLabel: '나',
      question,
      createdAt: formatCreatedAt(now),
      isMine: true,
    };
    setItems((current) => [newItem, ...current]);
  }, []);

  const updateQuestion = useCallback((id: string, question: string) => {
    setItems((current) =>
      current.map((item) => (item.id === id && item.isMine ? { ...item, question } : item)),
    );
  }, []);

  const deleteQuestion = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id || !item.isMine));
  }, []);

  const value = useMemo(
    () => ({ items, createQuestion, updateQuestion, deleteQuestion }),
    [items, createQuestion, updateQuestion, deleteQuestion],
  );

  return <QaContext.Provider value={value}>{children}</QaContext.Provider>;
}

export function useQaStore(): QaStoreValue {
  const value = useContext(QaContext);
  if (!value) {
    throw new Error('useQaStore는 QaProvider 안에서 사용해야 합니다.');
  }
  return value;
}
