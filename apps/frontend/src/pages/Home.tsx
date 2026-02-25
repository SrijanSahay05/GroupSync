/**
 * Home — GroupSync product landing page
 */
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import Navbar from '@/components/layout/Navbar'
import { Button } from '@/components/ui/button'
import { staggerContainer, staggerItem, slideUp } from '@/animations/variants'
import {
  Hotel, Link2, Users, BarChart3, FileSpreadsheet, Shield,
  ArrowRight, CheckCircle, Zap,
} from 'lucide-react'

const features = [
  {
    icon: Hotel,
    title: 'Live TBO Hotel Supply',
    desc: 'Search TBO\'s global hotel network in real-time. Lock rooms at live rates for your group event.',
    color: 'text-purple-500',
    bg: 'bg-purple-500/10',
  },
  {
    icon: Shield,
    title: 'Rate Parity Protection',
    desc: 'Private, obfuscated links keep negotiated MICE rates out of the public domain. Your rates stay yours.',
    color: 'text-blue-500',
    bg: 'bg-blue-500/10',
  },
  {
    icon: Users,
    title: 'Guest Self-Booking',
    desc: 'Guests click your private link, pick a package, and complete their own booking — no back-and-forth.',
    color: 'text-green-500',
    bg: 'bg-green-500/10',
  },
  {
    icon: BarChart3,
    title: 'Real-Time Dashboard',
    desc: 'Live inventory counts, TBO confirmation numbers, and booking status — all in one place.',
    color: 'text-orange-500',
    bg: 'bg-orange-500/10',
  },
  {
    icon: FileSpreadsheet,
    title: 'Hotel-Ready Export',
    desc: 'One-click CSV export with TBO confirmation numbers to hand off directly to the hotel at check-in.',
    color: 'text-pink-500',
    bg: 'bg-pink-500/10',
  },
  {
    icon: Zap,
    title: 'PreBook Validation',
    desc: 'Every booking is validated against TBO live availability before confirmation. Zero overbooking.',
    color: 'text-yellow-500',
    bg: 'bg-yellow-500/10',
  },
]

const steps = [
  { n: '01', title: 'Search Hotels', desc: 'Select country → city → hotel. Search live TBO rooms for your dates and guest config.' },
  { n: '02', title: 'Create Packages', desc: 'Pick rooms from TBO results, set selling price and room limits. Publish the event.' },
  { n: '03', title: 'Share Private Link', desc: 'Copy the obfuscated event URL and send to your guest list.' },
  { n: '04', title: 'Guests Self-Book', desc: 'Guests land on your branded microsite, pick a package, and confirm with TBO booking.' },
]

export default function Home() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Hero */}
      <section className="relative overflow-hidden">
        {/* Background glow */}
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute left-1/2 top-0 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-primary/8 blur-3xl" />
        </div>

        <motion.div
          variants={staggerContainer}
          initial="initial"
          animate="animate"
          className="mx-auto flex max-w-5xl flex-col items-center px-4 pt-24 pb-20 text-center"
        >
          <motion.div variants={staggerItem}>
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/8 px-4 py-1.5 text-sm font-medium text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" />
              Powered by TBO Holidays Hotel API
            </span>
          </motion.div>

          <motion.h1
            variants={slideUp}
            className="mt-6 text-5xl font-bold tracking-tight md:text-7xl"
          >
            Private hotel rooms
            <br />
            <span className="gradient-text">for your entire group.</span>
          </motion.h1>

          <motion.p
            variants={slideUp}
            className="mt-6 max-w-2xl text-lg text-muted-foreground md:text-xl"
          >
            GroupSync lets event planners lock real TBO hotel inventory to a private link.
            Guests self-book in real-time. No spreadsheets. No back-and-forth. No overbooking.
          </motion.p>

          <motion.div variants={staggerItem} className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Button size="lg" asChild className="h-12 px-8 text-base gap-2">
              <Link to="/register">
                Start Planning <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="h-12 px-8 text-base">
              <Link to="/login">Sign In</Link>
            </Button>
          </motion.div>

          {/* Trust badges */}
          <motion.div variants={staggerItem} className="mt-8 flex flex-wrap items-center justify-center gap-6 text-sm text-muted-foreground">
            {['Real-time TBO inventory', 'PreBook validation', 'Zero overbooking', 'UUID private links'].map((b) => (
              <span key={b} className="flex items-center gap-1.5">
                <CheckCircle className="h-3.5 w-3.5 text-green-500" />
                {b}
              </span>
            ))}
          </motion.div>
        </motion.div>
      </section>

      {/* How it works */}
      <section className="border-t border-border/50 bg-muted/20 py-20">
        <div className="mx-auto max-w-5xl px-4">
          <motion.div
            variants={staggerContainer}
            initial="initial"
            whileInView="animate"
            viewport={{ once: true }}
            className="text-center"
          >
            <motion.p variants={staggerItem} className="text-sm font-medium text-primary">HOW IT WORKS</motion.p>
            <motion.h2 variants={staggerItem} className="mt-2 text-3xl font-bold md:text-4xl">
              From hotel search to booked group — in minutes
            </motion.h2>
          </motion.div>

          <motion.div
            variants={staggerContainer}
            initial="initial"
            whileInView="animate"
            viewport={{ once: true }}
            className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4"
          >
            {steps.map((step) => (
              <motion.div key={step.n} variants={staggerItem} className="relative">
                <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl border border-primary/20 bg-primary/8">
                  <span className="text-lg font-bold text-primary">{step.n}</span>
                </div>
                <h3 className="font-semibold">{step.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{step.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20">
        <div className="mx-auto max-w-5xl px-4">
          <motion.div
            variants={staggerContainer}
            initial="initial"
            whileInView="animate"
            viewport={{ once: true }}
          >
            <motion.div variants={staggerItem} className="text-center mb-12">
              <p className="text-sm font-medium text-primary">FEATURES</p>
              <h2 className="mt-2 text-3xl font-bold md:text-4xl">
                Everything planners need. Nothing they don't.
              </h2>
            </motion.div>

            <motion.div
              variants={staggerContainer}
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
              {features.map((f) => (
                <motion.div
                  key={f.title}
                  variants={staggerItem}
                  className="card-hover rounded-xl border border-border/60 bg-card p-6"
                >
                  <div className={`feature-icon ${f.bg} mb-4`}>
                    <f.icon className={`h-5 w-5 ${f.color}`} />
                  </div>
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="border-t border-border/50 py-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mx-auto max-w-3xl px-4 text-center"
        >
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-10">
            <h2 className="text-3xl font-bold">Ready to ditch the spreadsheets?</h2>
            <p className="mt-3 text-muted-foreground">
              Create your first event in under 5 minutes. TBO hotel inventory, private links, and real-time booking — all included.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Button size="lg" asChild className="h-12 px-8 gap-2">
                <Link to="/register">
                  Create Free Account <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button size="lg" variant="ghost" asChild>
                <Link to="/login">Already have an account</Link>
              </Button>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50 py-8">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-4 text-sm text-muted-foreground sm:flex-row">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                <path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
            GroupSync
          </div>
          <p>Powered by TBO Holidays Hotel API V2.1</p>
          <div className="flex gap-4">
            <Link to="/login" className="hover:text-foreground transition-colors">Sign In</Link>
            <Link to="/register" className="hover:text-foreground transition-colors">Register</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
