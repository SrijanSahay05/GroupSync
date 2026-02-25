import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import Navbar from '@/components/layout/Navbar'
import { Button } from '@/components/ui/button'
import { slideUp, staggerContainer, staggerItem } from '@/animations/variants'

const features = [
  { icon: '🐍', title: 'Django + DRF', desc: 'Battle-tested REST API with JWT auth and OpenAPI docs.' },
  { icon: '⚛️', title: 'React + Vite', desc: 'Fast SPA with shadcn/ui, Tailwind, and Framer Motion.' },
  { icon: '🤖', title: 'LangGraph Agents', desc: 'Multi-step AI workflows powered by Ollama LLMs.' },
  { icon: '🐘', title: 'PostgreSQL + pgvector', desc: 'Relational DB with built-in vector similarity search.' },
  { icon: '⚡', title: 'Celery + Redis', desc: 'Async task queue for background AI jobs.' },
  { icon: '🐳', title: 'Docker Compose', desc: 'One command to run the entire dev or prod stack.' },
]

export default function Home() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="flex flex-col items-center justify-center px-4 py-24 text-center">
        <motion.div
          variants={staggerContainer}
          initial="initial"
          animate="animate"
          className="max-w-4xl space-y-8"
        >
          <motion.div variants={staggerItem}>
            <span className="inline-block rounded-full border border-primary/30 bg-primary/10 px-4 py-1 text-sm text-primary">
              Production-grade AI boilerplate
            </span>
          </motion.div>

          <motion.h1
            variants={slideUp}
            className="text-6xl font-bold tracking-tight md:text-7xl"
          >
            Forge your stack.{' '}
            <span className="bg-gradient-to-r from-primary to-purple-400 bg-clip-text text-transparent">
              Ship with confidence.
            </span>
          </motion.h1>

          <motion.p
            variants={slideUp}
            className="mx-auto max-w-2xl text-xl text-muted-foreground"
          >
            FORGE is a batteries-included boilerplate for building AI-powered web applications.
            Django · React · LangChain · LangGraph · Ollama · Docker.
          </motion.p>

          <motion.div variants={staggerItem} className="flex flex-wrap items-center justify-center gap-4">
            <Button size="lg" asChild>
              <Link to="/register">Start Building</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link to="/login">Sign In</Link>
            </Button>
          </motion.div>

          <motion.div
            variants={staggerContainer}
            className="mt-16 grid grid-cols-2 gap-4 text-left md:grid-cols-3"
          >
            {features.map((f) => (
              <motion.div
                key={f.title}
                variants={staggerItem}
                className="rounded-lg border border-border bg-card p-4"
              >
                <div className="mb-2 text-2xl">{f.icon}</div>
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{f.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </motion.div>
      </main>
    </div>
  )
}
