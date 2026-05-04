import Link from "next/link";
import { ArrowRight, Sparkles, Wallet, Clock, Target, MessageSquare } from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-bg">
      {/* Navbar */}
      <nav className="fixed top-0 inset-x-0 z-50 backdrop-blur-md bg-bg/70 border-b border-border">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-accent to-accent-hover flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-fg">Mayordomo</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/login" className="btn-ghost text-sm">
              Entrar
            </Link>
            <Link href="/signup" className="btn-primary text-sm">
              Empezar
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="pt-40 pb-24 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-subtle border border-accent/20 text-accent text-xs font-medium mb-6">
            <Sparkles className="w-3 h-3" />
            Tu mayordomo personal con IA
          </div>
          <h1 className="text-5xl md:text-6xl font-bold tracking-tight text-fg mb-6">
            Tu plata y tu tiempo. <br />
            <span className="text-accent">En orden.</span>
          </h1>
          <p className="text-lg text-fg-muted max-w-xl mx-auto mb-10">
            Le hablas natural y él se encarga. Registra tus gastos, tus eventos,
            tus metas. Te recuerda quién eres, cómo gastas, qué te falta. Como
            un mayordomo digital que vive en tu bolsillo.
          </p>
          <div className="flex items-center justify-center gap-3">
            <Link href="/signup" className="btn-primary text-base px-6 py-3">
              Crear cuenta gratis <ArrowRight className="w-4 h-4" />
            </Link>
            <Link href="/login" className="btn-secondary text-base px-6 py-3">
              Ya tengo cuenta
            </Link>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 px-6 border-t border-border">
        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            <FeatureCard
              icon={<MessageSquare className="w-5 h-5" />}
              title="Hablas, él anota"
              desc="“Gasté 25 mil en almuerzo” y listo. Sin formularios."
            />
            <FeatureCard
              icon={<Wallet className="w-5 h-5" />}
              title="Tu plata, clara"
              desc="Gastos, ingresos, presupuestos y diezmo en un solo lugar."
            />
            <FeatureCard
              icon={<Clock className="w-5 h-5" />}
              title="Tu tiempo, tuyo"
              desc="Tareas, eventos, recordatorios y bloques de trabajo."
            />
            <FeatureCard
              icon={<Target className="w-5 h-5" />}
              title="Tus metas, vivas"
              desc="Define lo que quieres lograr y mide tu progreso real."
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-10 px-6 border-t border-border text-center text-fg-subtle text-sm">
        Hecho para uso personal · Privado · Sincronizado en todos tus dispositivos
      </footer>
    </main>
  );
}

function FeatureCard({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="card p-5">
      <div className="w-9 h-9 rounded-md bg-accent-subtle text-accent flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="font-semibold text-fg mb-1">{title}</h3>
      <p className="text-sm text-fg-muted">{desc}</p>
    </div>
  );
}
