import { projectMetadata } from '@ai-mind-map/shared';

export function App() {
  return (
    <main className="app-shell">
      <section className="hero-card">
        <p className="eyebrow">Phase 0 skeleton</p>
        <h1>{projectMetadata.displayName}</h1>
        <p>
          React + Vite PWA shell for future mind map editing, document import,
          candidate change review, and AI-assisted workflows.
        </p>
      </section>
    </main>
  );
}
