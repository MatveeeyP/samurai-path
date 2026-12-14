import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { trpc } from "@/lib/trpc";
import "./study.css";

const subjects = [
  { title: "Профильная математика", slug: "math", project: "AC437B34557F88EA4115D2F374B0A07B" },
  { title: "Русский язык", slug: "russian", project: "AF0ED3F2557F8FFC4C06F80B6803FD26" },
  { title: "Информатика", slug: "informatics", project: "B9ACA5BBB2E19E434CD6BEC25284C67F" },
];

function StudyLayout({ children }: { children: ReactNode }) {
  return (
    <div className="study-site">
      <header className="study-header">
        <Link href="/" className="study-brand"><span className="study-mark" aria-hidden="true" />Путь самурая</Link>
        <nav aria-label="Основная навигация">
          <Link href="/practice">Практика</Link>
          <Link href="/variants">Пробники</Link>
          <Link href="/diagnostics">Диагностика</Link>
          <Link href="/timer">Таймер</Link>
        </nav>
        <Link href="/profile" className="study-button study-dark">Кабинет</Link>
      </header>
      <main className="study-main">{children}</main>
    </div>
  );
}

export function StudyHome() {
  return (
    <StudyLayout>
      <section className="study-hero">
        <div>
          <h1>Твой путь<br />к ЕГЭ</h1>
          <p>Решай задания ФИПИ по трём предметам.</p>
          <div className="study-actions">
            <Link href="/practice" className="study-button study-primary">Начать практику</Link>
            <Link href="/assistant" className="study-button study-outline">Спроси у Самурая</Link>
          </div>
        </div>
        <div className="study-sun" aria-hidden="true"><div className="study-ronin" /></div>
      </section>
      <section className="study-actions" aria-label="Предметы">
        {subjects.map(subject => (
          <Link key={subject.slug} href={`/practice?subject=${subject.slug}`} className="study-button study-outline">{subject.title}</Link>
        ))}
      </section>
      <section className="study-steps" aria-label="Шаги подготовки">
        {[
          { title: "Пройди диагностику", href: "/diagnostics" },
          { title: "Решай задания", href: "/practice" },
          { title: "Следи за прогрессом", href: "/profile" },
        ].map((step, index) => (
          <Link key={step.href} href={step.href}><span aria-hidden="true">0{index + 1}</span>{step.title}</Link>
        ))}
      </section>
    </StudyLayout>
  );
}

export function StudyPractice() {
  const selected = new URLSearchParams(window.location.search).get("subject");
  const [subject, setSubject] = useState(subjects.find(item => item.slug === selected) ?? subjects[0]);
  const source = `https://ege.fipi.ru/bank/index.php?proj=${subject.project}`;
  return (
    <StudyLayout>
      <h1>Практика</h1>
      <div className="study-actions" aria-label="Предметы">
        {subjects.map(item => (
          <button key={item.slug} type="button" className={`study-button ${item.slug === subject.slug ? "study-primary" : "study-outline"}`} aria-pressed={item.slug === subject.slug} onClick={() => setSubject(item)}>{item.title}</button>
        ))}
      </div>
      <section className="study-panel">
        <h2>{subject.title}</h2>
        <p>Официальный банк заданий ЕГЭ.</p>
        <div className="study-actions">
          <a href={source} className="study-button study-primary">Открыть банк ФИПИ</a>
          <Link href="/assistant" className="study-button study-outline">Спроси у Самурая</Link>
        </div>
      </section>
      <Link href="/practice/local">Тренировочный каталог проекта</Link>
    </StudyLayout>
  );
}

export function StudyVariants() {
  return (
    <StudyLayout>
      <h1>Пробники ЕГЭ</h1>
      <section className="study-steps" aria-label="Варианты">
        <a href="https://fipi.ru/ege/demoversii-specifikacii-kodifikatory">Демоверсии ЕГЭ</a>
        <a href="https://fipi.ru/ege/otkrytyy-bank-zadaniy-ege/otkrytyye-varianty-kim-ege">Открытые варианты ФИПИ</a>
        <Link href="/variants/local">Тренировочные варианты</Link>
      </section>
    </StudyLayout>
  );
}

export function StudyAssistant() {
  const { isAuthenticated, loading } = useAuth();
  const taskId = Number(new URLSearchParams(window.location.search).get("task"));
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<"hint" | "solution">("hint");
  const request = trpc.ai.askSamurai.useMutation();
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!question.trim() || request.isPending) return;
    request.mutate({ question: question.trim(), mode, taskId: Number.isSafeInteger(taskId) && taskId > 0 ? taskId : undefined });
  };
  return (
    <StudyLayout>
      <h1>Спроси у Самурая</h1>
      <section className="study-panel study-chat">
        {loading ? <p role="status">Загрузка…</p> : !isAuthenticated ? (
          <a href={getLoginUrl()} className="study-button study-primary">Войти и задать вопрос</a>
        ) : (
          <form onSubmit={send}>
            <div className="study-actions" aria-label="Режим ответа">
              <button type="button" className="study-button study-outline" aria-pressed={mode === "hint"} onClick={() => setMode("hint")}>Дай подсказку</button>
              <button type="button" className="study-button study-outline" aria-pressed={mode === "solution"} onClick={() => setMode("solution")}>Разбери решение</button>
            </div>
            <label htmlFor="samurai-question">Твой вопрос</label>
            <textarea id="samurai-question" value={question} onChange={event => setQuestion(event.target.value)} maxLength={4000} rows={5} required />
            <button type="submit" className="study-button study-primary" disabled={request.isPending || !question.trim()}>{request.isPending ? "Самурай отвечает…" : "Отправить"}</button>
            {request.error && <p role="alert">{request.error.message}</p>}
            {request.data && <p className="study-reply" aria-live="polite">{request.data.reply}</p>}
          </form>
        )}
      </section>
    </StudyLayout>
  );
}
