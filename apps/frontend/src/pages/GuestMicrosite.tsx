/**
 * GuestMicrosite — Public landing page for event guests
 * Themed automatically based on event type (wedding / conference / retreat / trip / default)
 */
import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  CalendarDays, MapPin, Users, CheckCircle, AlertTriangle,
  Loader2, Clock, Star, Lock, ArrowRight,
} from 'lucide-react'
import { guestApi, type Package } from '@/api/groupsync'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

// ─── Theme Detection ──────────────────────────────────────────────────────────

type ThemeKey = 'wedding' | 'conference' | 'retreat' | 'trip' | 'default'

function detectTheme(name: string, description: string): ThemeKey {
  const text = `${name} ${description}`.toLowerCase()
  if (/wedding|shadi|vivah|bride|groom|shaadi|reception|sangeet|mehendi/.test(text)) return 'wedding'
  if (/conference|summit|symposium|congress|forum|seminar|medical affairs|pharma|kol/.test(text)) return 'conference'
  if (/offsite|retreat|leadership|corporate|outing|annual meet|strategy/.test(text)) return 'retreat'
  if (/trip|tour|travel|holiday|vacation|excursion|getaway|journey|adventure/.test(text)) return 'trip'
  return 'default'
}

// ─── Theme Definitions ────────────────────────────────────────────────────────

interface Theme {
  key: ThemeKey
  pageBg: string
  heroBg: string | ((primary: string, secondary: string) => string)
  heroText: string
  heroMuted: string
  primaryColor: string
  accentColor: string
  cardBg: string
  cardBorder: string
  cardRadius: string
  headingFont: string
  bodyFont: string
  badgeBg: string
  badgeText: string
  btnStyle: React.CSSProperties
  btnHoverClass: string
  deadlineColor: string
  sectionHeadingClass: string
  fontUrl?: string
}

const THEMES: Record<ThemeKey, Theme> = {
  wedding: {
    key: 'wedding',
    pageBg: '#FDF6EC',
    heroBg: () => 'linear-gradient(160deg, #4a0f1a 0%, #7B1C2E 60%, #5c1220 100%)',
    heroText: '#FDF6EC',
    heroMuted: '#e8c99a',
    primaryColor: '#7B1C2E',
    accentColor: '#C9A84C',
    cardBg: '#fffbf2',
    cardBorder: '1.5px solid #e8d5a3',
    cardRadius: '4px',
    headingFont: "'Cormorant Garamond', Georgia, serif",
    bodyFont: "'Lato', sans-serif",
    badgeBg: '#fdf3e0',
    badgeText: '#7B1C2E',
    btnStyle: { background: '#7B1C2E', color: '#FDF6EC', border: 'none', fontFamily: "'Lato', sans-serif", letterSpacing: '0.04em' },
    btnHoverClass: '',
    deadlineColor: '#C9A84C',
    sectionHeadingClass: '',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=Lato:wght@300;400;700&display=swap',
  },
  conference: {
    key: 'conference',
    pageBg: '#F8F9FB',
    heroBg: () => 'linear-gradient(180deg, #0F2645 0%, #0d1f38 100%)',
    heroText: '#FFFFFF',
    heroMuted: '#94aec4',
    primaryColor: '#0F2645',
    accentColor: '#F59E0B',
    cardBg: '#FFFFFF',
    cardBorder: '1px solid #E2E8F0',
    cardRadius: '2px',
    headingFont: "'IBM Plex Sans', system-ui, sans-serif",
    bodyFont: "'IBM Plex Sans', system-ui, sans-serif",
    badgeBg: '#EFF6FF',
    badgeText: '#0F2645',
    btnStyle: { background: '#0F2645', color: '#FFFFFF', border: 'none', fontFamily: "'IBM Plex Sans', sans-serif", letterSpacing: '0.06em', textTransform: 'uppercase', fontSize: '11px', fontWeight: 700 },
    btnHoverClass: '',
    deadlineColor: '#F59E0B',
    sectionHeadingClass: '',
    fontUrl: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@300;400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap',
  },
  retreat: {
    key: 'retreat',
    pageBg: '#F0F7EC',
    heroBg: () => 'linear-gradient(150deg, #1e3a0f 0%, #2D5016 70%, #3a6b1c 100%)',
    heroText: '#F0F7EC',
    heroMuted: '#b8d9a0',
    primaryColor: '#2D5016',
    accentColor: '#8FC45B',
    cardBg: '#FAFFF8',
    cardBorder: '1.5px solid #c8e6b5',
    cardRadius: '16px',
    headingFont: "'Fraunces', Georgia, serif",
    bodyFont: "'DM Sans', system-ui, sans-serif",
    badgeBg: '#e8f5e1',
    badgeText: '#2D5016',
    btnStyle: { background: '#2D5016', color: '#F0F7EC', border: 'none', fontFamily: "'DM Sans', sans-serif", borderRadius: '24px' },
    btnHoverClass: '',
    deadlineColor: '#8FC45B',
    sectionHeadingClass: '',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;0,9..144,700;1,9..144,400&family=DM+Sans:wght@300;400;500;600&display=swap',
  },
  trip: {
    key: 'trip',
    pageBg: '#FFF8F3',
    heroBg: () => 'linear-gradient(135deg, #C85A2B 0%, #e07050 40%, #d4436a 100%)',
    heroText: '#FFFFFF',
    heroMuted: '#ffd4be',
    primaryColor: '#C85A2B',
    accentColor: '#E8846A',
    cardBg: '#FFFFFF',
    cardBorder: '1.5px solid #ffd4be',
    cardRadius: '12px',
    headingFont: "'Syne', system-ui, sans-serif",
    bodyFont: "'Nunito', system-ui, sans-serif",
    badgeBg: '#fff3ee',
    badgeText: '#C85A2B',
    btnStyle: { background: '#C85A2B', color: '#FFFFFF', border: 'none', fontFamily: "'Syne', sans-serif", fontWeight: 700, borderRadius: '8px' },
    btnHoverClass: '',
    deadlineColor: '#E8846A',
    sectionHeadingClass: '',
    fontUrl: 'https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=Nunito:wght@300;400;600;700&display=swap',
  },
  default: {
    key: 'default',
    pageBg: '#F9FAFB',
    heroBg: (p, s) => `linear-gradient(135deg, ${p}1a, ${s}0d)`,
    heroText: '#111827',
    heroMuted: '#6B7280',
    primaryColor: '#6d28d9',
    accentColor: '#4c1d95',
    cardBg: '#FFFFFF',
    cardBorder: '1px solid #E5E7EB',
    cardRadius: '8px',
    headingFont: 'system-ui, sans-serif',
    bodyFont: 'system-ui, sans-serif',
    badgeBg: '#EDE9FE',
    badgeText: '#5B21B6',
    btnStyle: {},
    btnHoverClass: '',
    deadlineColor: '#D97706',
    sectionHeadingClass: '',
  },
}

// ─── Decorative SVG Elements ──────────────────────────────────────────────────

function WeddingDivider() {
  return (
    <div className="flex items-center justify-center gap-3 my-1" aria-hidden="true">
      <div style={{ height: '1px', flex: 1, background: 'linear-gradient(to right, transparent, #C9A84C)' }} />
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
        <circle cx="14" cy="14" r="3" fill="#C9A84C" />
        <path d="M14 4 C11 8 6 8 4 14 C6 20 11 20 14 24 C17 20 22 20 24 14 C22 8 17 8 14 4Z" stroke="#C9A84C" strokeWidth="0.8" fill="none" />
        <path d="M14 7 C12.5 10 9.5 10 8 14 C9.5 18 12.5 18 14 21 C15.5 18 18.5 18 20 14 C18.5 10 15.5 10 14 7Z" stroke="#C9A84C" strokeWidth="0.5" fill="none" opacity="0.5" />
        <circle cx="4" cy="14" r="1.5" fill="#C9A84C" opacity="0.6" />
        <circle cx="24" cy="14" r="1.5" fill="#C9A84C" opacity="0.6" />
      </svg>
      <div style={{ height: '1px', flex: 1, background: 'linear-gradient(to left, transparent, #C9A84C)' }} />
    </div>
  )
}

function WeddingBorderPattern() {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
      <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="wp" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M20 4 C18 8 12 8 10 14 C12 20 18 20 20 26 C22 20 28 20 30 14 C28 8 22 8 20 4Z" fill="none" stroke="#C9A84C" strokeWidth="0.4" opacity="0.15" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#wp)" />
      </svg>
    </div>
  )
}

function RetreatLeafAccent() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M8 40 Q24 8 40 8 Q40 24 24 40 Q16 40 8 40Z" fill="#2D5016" opacity="0.15" />
      <path d="M8 40 L24 24" stroke="#2D5016" strokeWidth="1" opacity="0.3" />
    </svg>
  )
}

function TripMapPin() {
  return (
    <svg width="20" height="24" viewBox="0 0 20 24" fill="none" aria-hidden="true" style={{ display: 'inline', verticalAlign: 'middle' }}>
      <path d="M10 0C4.48 0 0 4.48 0 10C0 17.5 10 24 10 24C10 24 20 17.5 20 10C20 4.48 15.52 0 10 0Z" fill="#C85A2B" opacity="0.9" />
      <circle cx="10" cy="10" r="4" fill="white" opacity="0.9" />
    </svg>
  )
}

function ConferenceBadge({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <span style={{
      display: 'inline-block',
      padding: '2px 8px',
      background: '#0F264520',
      color: '#0F2645',
      fontSize: '10px',
      fontFamily: "'IBM Plex Mono', monospace",
      fontWeight: 500,
      letterSpacing: '0.08em',
      textTransform: 'uppercase',
      borderLeft: '2px solid #F59E0B',
      ...style,
    }}>
      {children}
    </span>
  )
}

// ─── Package Card (themed) ────────────────────────────────────────────────────

function PackageCard({
  pkg,
  theme,
  onSelect,
}: {
  pkg: Package
  theme: Theme
  onSelect: (pkg: Package) => void
}) {
  const atPropertySupplements = pkg.supplements?.filter((s) => s.Type === 'AtProperty') ?? []
  const availPct = pkg.max_rooms > 0 ? (pkg.booked_rooms / pkg.max_rooms) * 100 : 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      style={{ opacity: pkg.is_sold_out ? 0.6 : 1 }}
    >
      <div style={{
        background: theme.cardBg,
        border: theme.cardBorder,
        borderRadius: theme.cardRadius,
        padding: '20px',
        fontFamily: theme.bodyFont,
        boxShadow: theme.key === 'wedding'
          ? '0 2px 16px #7B1C2E0a'
          : theme.key === 'retreat'
          ? '0 2px 12px #2D50160a'
          : '0 1px 4px rgba(0,0,0,0.06)',
        transition: 'box-shadow 0.2s',
        ...(theme.key === 'conference' ? { borderLeft: '3px solid #0F2645' } : {}),
        ...(theme.key === 'wedding' ? { borderTop: `2px solid ${theme.accentColor}` } : {}),
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '12px' }}>
          <div style={{ flex: 1 }}>
            <p style={{
              fontFamily: theme.headingFont,
              fontSize: theme.key === 'wedding' ? '18px' : theme.key === 'conference' ? '13px' : '16px',
              fontWeight: theme.key === 'conference' ? 600 : 700,
              color: theme.primaryColor,
              textTransform: theme.key === 'conference' ? 'uppercase' : 'none',
              letterSpacing: theme.key === 'conference' ? '0.04em' : 'normal',
              margin: 0,
            }}>{pkg.name}</p>
            <p style={{ fontSize: '12px', color: '#888', marginTop: '2px' }}>{pkg.tbo_room_name}</p>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <p style={{
              fontFamily: theme.headingFont,
              fontSize: '22px',
              fontWeight: 700,
              color: theme.primaryColor,
              margin: 0,
              lineHeight: 1.1,
            }}>₹{parseFloat(pkg.selling_price).toLocaleString()}</p>
            <p style={{ fontSize: '11px', color: '#999', marginTop: '2px' }}>per room</p>
          </div>
        </div>

        {/* Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
          {theme.key === 'conference' ? (
            <>
              <ConferenceBadge>{(pkg.meal_type || 'Room Only').replace(/_/g, ' ')}</ConferenceBadge>
              {pkg.is_refundable
                ? <ConferenceBadge style={{ borderLeftColor: '#10B981' }}>Refundable</ConferenceBadge>
                : <ConferenceBadge style={{ borderLeftColor: '#EF4444' }}>Non-refundable</ConferenceBadge>}
            </>
          ) : (
            <>
              <span style={{
                background: theme.badgeBg, color: theme.badgeText,
                padding: '2px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 500,
              }}>
                {(pkg.meal_type || 'Room Only').replace(/_/g, ' ')}
              </span>
              {pkg.is_refundable ? (
                <span style={{
                  background: '#ecfdf5', color: '#059669',
                  padding: '2px 10px', borderRadius: '999px', fontSize: '11px',
                  display: 'flex', alignItems: 'center', gap: '4px',
                }}>
                  <CheckCircle style={{ width: '11px', height: '11px' }} /> Refundable
                </span>
              ) : (
                <span style={{
                  background: '#fff7ed', color: '#c2410c',
                  padding: '2px 10px', borderRadius: '999px', fontSize: '11px',
                }}>
                  Non-refundable
                </span>
              )}
            </>
          )}
        </div>

        {pkg.inclusion && (
          <p style={{ fontSize: '12px', color: '#6b7280', marginBottom: '10px' }}>{pkg.inclusion}</p>
        )}

        {atPropertySupplements.length > 0 && (
          <div style={{
            background: '#fefce8', border: '1px solid #fde68a',
            borderRadius: theme.cardRadius, padding: '8px 10px', marginBottom: '10px',
          }}>
            <p style={{ fontSize: '11px', fontWeight: 600, color: '#92400e', display: 'flex', alignItems: 'center', gap: '4px', margin: 0 }}>
              <AlertTriangle style={{ width: '12px', height: '12px' }} /> Payable at hotel:
            </p>
            {atPropertySupplements.map((s, i) => (
              <p key={i} style={{ fontSize: '11px', color: '#b45309', margin: '2px 0 0 0' }}>• {s.Description}</p>
            ))}
          </div>
        )}

        {pkg.max_rooms_per_guest > 0 && (
          <p style={{ fontSize: '11px', color: '#9ca3af', marginBottom: '10px' }}>
            Max {pkg.max_rooms_per_guest} room{pkg.max_rooms_per_guest !== 1 ? 's' : ''} per guest
          </p>
        )}

        {/* Availability + CTA */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px' }}>
          <span style={{ fontSize: '12px', color: pkg.is_sold_out ? '#ef4444' : '#6b7280' }}>
            {pkg.is_sold_out ? 'Sold out' : `${pkg.available_rooms} of ${pkg.max_rooms} rooms left`}
          </span>
          <button
            disabled={pkg.is_sold_out}
            onClick={() => onSelect(pkg)}
            style={{
              ...theme.btnStyle,
              padding: '7px 18px',
              fontSize: '13px',
              cursor: pkg.is_sold_out ? 'not-allowed' : 'pointer',
              opacity: pkg.is_sold_out ? 0.5 : 1,
              display: 'flex', alignItems: 'center', gap: '6px',
              transition: 'opacity 0.15s',
            }}
          >
            {pkg.is_sold_out ? 'Sold Out' : (
              <>Book Now {theme.key === 'trip' ? <TripMapPin /> : <ArrowRight style={{ width: '14px', height: '14px' }} />}</>
            )}
          </button>
        </div>

        {/* Progress bar */}
        {!pkg.is_sold_out && pkg.max_rooms > 0 && (
          <div style={{ marginTop: '10px', height: '3px', borderRadius: '9999px', background: '#e5e7eb' }}>
            <div style={{
              height: '100%', borderRadius: '9999px',
              width: `${availPct}%`,
              background: theme.key === 'wedding'
                ? `linear-gradient(to right, ${theme.primaryColor}, ${theme.accentColor})`
                : theme.primaryColor,
            }} />
          </div>
        )}
      </div>
    </motion.div>
  )
}

// ─── Email Gate (themed) ──────────────────────────────────────────────────────

function EmailGate({
  theme, eventName,
  emailInput, setEmailInput,
  emailError, setEmailError,
  isVerifying, onVerify,
}: {
  theme: Theme; eventName: string
  emailInput: string; setEmailInput: (v: string) => void
  emailError: string; setEmailError: (v: string) => void
  isVerifying: boolean; onVerify: () => void
}) {
  if (theme.key === 'wedding') {
    return (
      <div style={{ minHeight: '100vh', background: theme.pageBg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', fontFamily: theme.bodyFont, position: 'relative' }}>
        <WeddingBorderPattern />
        <div style={{ width: '100%', maxWidth: '400px', textAlign: 'center', position: 'relative', zIndex: 1 }}>
          <div style={{ marginBottom: '8px', color: theme.accentColor, fontSize: '13px', letterSpacing: '0.18em', textTransform: 'uppercase', fontFamily: theme.bodyFont }}>
            Private Celebration
          </div>
          <h1 style={{ fontFamily: theme.headingFont, fontSize: '32px', fontWeight: 700, color: theme.primaryColor, margin: '0 0 4px 0', lineHeight: 1.2 }}>{eventName}</h1>
          <WeddingDivider />
          <p style={{ color: '#9a7a5a', fontSize: '14px', margin: '12px 0 24px' }}>
            Please enter your email to verify your invitation
          </p>
          <div style={{ background: '#fffbf2', border: '1px solid #e8d5a3', borderRadius: '4px', padding: '24px' }}>
            <label style={{ display: 'block', fontFamily: theme.bodyFont, fontSize: '12px', color: '#7B1C2E', marginBottom: '6px', letterSpacing: '0.06em', textTransform: 'uppercase', textAlign: 'left' }}>
              Your Email Address
            </label>
            <Input
              type="email"
              placeholder="you@example.com"
              value={emailInput}
              onChange={(e) => { setEmailInput(e.target.value); setEmailError('') }}
              onKeyDown={(e) => e.key === 'Enter' && onVerify()}
              autoFocus
              style={{ borderColor: '#e8d5a3', background: '#FDF6EC', marginBottom: '12px' }}
            />
            {emailError && (
              <p style={{ color: '#c0392b', fontSize: '12px', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <AlertTriangle style={{ width: '12px', height: '12px' }} /> {emailError}
              </p>
            )}
            <button onClick={onVerify} disabled={isVerifying} style={{ ...theme.btnStyle, width: '100%', padding: '10px', fontSize: '14px', cursor: isVerifying ? 'wait' : 'pointer', letterSpacing: '0.1em' }}>
              {isVerifying ? 'Verifying…' : 'Enter'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (theme.key === 'conference') {
    return (
      <div style={{ minHeight: '100vh', background: theme.pageBg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', fontFamily: theme.bodyFont }}>
        <div style={{ width: '100%', maxWidth: '420px' }}>
          <div style={{ background: theme.primaryColor, padding: '24px 28px 20px', marginBottom: '-1px' }}>
            <ConferenceBadge style={{ marginBottom: '12px', display: 'inline-block' }}>Restricted Access</ConferenceBadge>
            <h1 style={{ fontFamily: theme.headingFont, fontSize: '20px', fontWeight: 700, color: '#FFFFFF', margin: 0, letterSpacing: '0.01em' }}>{eventName}</h1>
          </div>
          <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderTop: `3px solid ${theme.accentColor}`, padding: '24px 28px' }}>
            <p style={{ fontSize: '13px', color: '#475569', marginBottom: '20px' }}>
              Access to this event's booking portal is restricted. Enter your registered email to continue.
            </p>
            <label style={{ display: 'block', fontSize: '11px', fontFamily: "'IBM Plex Mono', monospace", letterSpacing: '0.06em', textTransform: 'uppercase', color: '#64748b', marginBottom: '6px' }}>
              Registered Email
            </label>
            <Input
              type="email"
              placeholder="delegate@organisation.com"
              value={emailInput}
              onChange={(e) => { setEmailInput(e.target.value); setEmailError('') }}
              onKeyDown={(e) => e.key === 'Enter' && onVerify()}
              autoFocus
              style={{ borderRadius: '2px', borderColor: '#CBD5E1', marginBottom: '12px' }}
            />
            {emailError && (
              <p style={{ color: '#dc2626', fontSize: '12px', marginBottom: '10px' }}>{emailError}</p>
            )}
            <button onClick={onVerify} disabled={isVerifying} style={{ ...theme.btnStyle, width: '100%', padding: '10px', fontSize: '11px', cursor: isVerifying ? 'wait' : 'pointer', borderRadius: '2px' }}>
              {isVerifying ? 'VERIFYING…' : 'VERIFY & CONTINUE'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (theme.key === 'retreat') {
    return (
      <div style={{ minHeight: '100vh', background: theme.pageBg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', fontFamily: theme.bodyFont }}>
        <div style={{ width: '100%', maxWidth: '400px', textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
            <RetreatLeafAccent />
          </div>
          <h1 style={{ fontFamily: theme.headingFont, fontSize: '28px', fontWeight: 600, color: theme.primaryColor, margin: '0 0 8px' }}>{eventName}</h1>
          <p style={{ color: '#4b7c3a', fontSize: '14px', marginBottom: '24px' }}>
            This is a private retreat. Confirm your email to access the booking portal.
          </p>
          <div style={{ background: theme.cardBg, border: theme.cardBorder, borderRadius: theme.cardRadius, padding: '24px' }}>
            <Input
              type="email"
              placeholder="your@email.com"
              value={emailInput}
              onChange={(e) => { setEmailInput(e.target.value); setEmailError('') }}
              onKeyDown={(e) => e.key === 'Enter' && onVerify()}
              autoFocus
              style={{ borderColor: '#c8e6b5', background: '#f0f7ec', marginBottom: '12px' }}
            />
            {emailError && (
              <p style={{ color: '#dc2626', fontSize: '12px', marginBottom: '10px' }}>{emailError}</p>
            )}
            <button onClick={onVerify} disabled={isVerifying} style={{ ...theme.btnStyle, width: '100%', padding: '10px', fontSize: '14px', cursor: isVerifying ? 'wait' : 'pointer' }}>
              {isVerifying ? 'Verifying…' : 'Continue →'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (theme.key === 'trip') {
    return (
      <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #C85A2B 0%, #d4436a 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', fontFamily: theme.bodyFont }}>
        <div style={{ width: '100%', maxWidth: '400px', textAlign: 'center' }}>
          <div style={{ marginBottom: '12px' }}><TripMapPin /></div>
          <h1 style={{ fontFamily: theme.headingFont, fontSize: '32px', fontWeight: 800, color: '#FFFFFF', margin: '0 0 8px' }}>{eventName}</h1>
          <p style={{ color: '#ffd4be', fontSize: '14px', marginBottom: '28px' }}>
            Private group booking — enter your email to join the adventure!
          </p>
          <div style={{ background: '#FFFFFF', borderRadius: theme.cardRadius, padding: '24px' }}>
            <Input
              type="email"
              placeholder="you@email.com"
              value={emailInput}
              onChange={(e) => { setEmailInput(e.target.value); setEmailError('') }}
              onKeyDown={(e) => e.key === 'Enter' && onVerify()}
              autoFocus
              style={{ borderColor: '#ffd4be', marginBottom: '12px' }}
            />
            {emailError && (
              <p style={{ color: '#dc2626', fontSize: '12px', marginBottom: '10px' }}>{emailError}</p>
            )}
            <button onClick={onVerify} disabled={isVerifying} style={{ ...theme.btnStyle, width: '100%', padding: '10px', fontSize: '15px', cursor: isVerifying ? 'wait' : 'pointer' }}>
              {isVerifying ? 'Checking…' : "Let's Go →"}
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Default gate
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4">
      <div className="w-full max-w-sm space-y-4">
        <div className="text-center space-y-1">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Lock className="h-6 w-6 text-primary" />
          </div>
          <h1 className="text-xl font-bold">{eventName}</h1>
          <p className="text-sm text-muted-foreground">This is a private event. Enter your email to verify you're on the guest list.</p>
        </div>
        <div className="rounded-xl border bg-card p-4 space-y-3">
          <div className="space-y-1">
            <label className="text-sm font-medium">Your Email</label>
            <Input type="email" placeholder="you@example.com" value={emailInput}
              onChange={(e) => { setEmailInput(e.target.value); setEmailError('') }}
              onKeyDown={(e) => e.key === 'Enter' && onVerify()} autoFocus />
            {emailError && (
              <p className="text-xs text-destructive flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> {emailError}
              </p>
            )}
          </div>
          <Button className="w-full" onClick={onVerify} disabled={isVerifying}>
            {isVerifying ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verifying...</> : 'Continue'}
          </Button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function GuestMicrosite() {
  const { privateLink } = useParams<{ privateLink: string }>()
  const navigate = useNavigate()

  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null)
  const [emailInput, setEmailInput] = useState('')
  const [emailError, setEmailError] = useState('')
  const [isVerifying, setIsVerifying] = useState(false)

  const { data, isLoading, error } = useQuery({
    queryKey: ['guest-event', privateLink],
    queryFn: () => guestApi.getEvent(privateLink!),
    retry: false,
  })

  const theme = useMemo(() => {
    if (!data) return THEMES.default
    const { event } = data
    const key = detectTheme(event.name ?? '', event.description ?? '')
    const t = { ...THEMES[key] }
    if (key === 'default') {
      t.primaryColor = event.primary_color || '#6d28d9'
      t.accentColor = event.secondary_color || '#4c1d95'
    }
    return t
  }, [data])

  // Inject Google Fonts for the detected theme
  useEffect(() => {
    if (!theme.fontUrl) return
    const existing = document.getElementById('gs-theme-font')
    if (existing) existing.remove()
    const link = document.createElement('link')
    link.id = 'gs-theme-font'
    link.rel = 'stylesheet'
    link.href = theme.fontUrl
    document.head.appendChild(link)
    return () => { document.getElementById('gs-theme-font')?.remove() }
  }, [theme.fontUrl])

  const handleVerifyEmail = async () => {
    const email = emailInput.trim().toLowerCase()
    if (!email || !email.includes('@')) {
      setEmailError('Please enter a valid email address.')
      return
    }
    setIsVerifying(true)
    setEmailError('')
    try {
      const result = await guestApi.verifyEmail(privateLink!, email)
      if (result.allowed) {
        setVerifiedEmail(email)
      } else {
        setEmailError('Your email is not on the guest list for this event.')
      }
    } catch {
      setEmailError('Verification failed. Please try again.')
    } finally {
      setIsVerifying(false)
    }
  }

  const handleSelectPackage = (pkg: Package) => {
    navigate(`/e/${privateLink}/book`, { state: { pkg, verifiedEmail } })
  }

  if (isLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error) {
    const isExpired = (error as { response?: { status: number } }).response?.status === 410
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <AlertTriangle className="h-12 w-12 text-muted-foreground/40" />
        <h1 className="text-xl font-bold">
          {isExpired ? 'This booking link has expired' : 'Event not found'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isExpired
            ? 'The booking deadline for this event has passed.'
            : 'This link may be invalid or the event is no longer available.'}
        </p>
      </div>
    )
  }

  if (!data) return null

  const { event, hotel_images, hotel_description, hotel_name, hotel_rating, hotel_address, has_guest_list } =
    data as typeof data & { has_guest_list: boolean }

  if (has_guest_list && !verifiedEmail) {
    return (
      <EmailGate
        theme={theme} eventName={event.name}
        emailInput={emailInput} setEmailInput={setEmailInput}
        emailError={emailError} setEmailError={setEmailError}
        isVerifying={isVerifying} onVerify={handleVerifyEmail}
      />
    )
  }

  const packages = event.packages ?? []
  const bookingDeadline = new Date(event.validity_date)
  const isDeadlineSoon = bookingDeadline.getTime() - Date.now() < 3 * 24 * 60 * 60 * 1000

  const heroBg = typeof theme.heroBg === 'function'
    ? theme.heroBg(event.primary_color || theme.primaryColor, event.secondary_color || theme.accentColor)
    : theme.heroBg

  // ── Wedding Layout ────────────────────────────────────────────────────────
  if (theme.key === 'wedding') {
    return (
      <div style={{ minHeight: '100vh', background: theme.pageBg, fontFamily: theme.bodyFont, position: 'relative' }}>
        <WeddingBorderPattern />
        {/* Hero */}
        <div style={{ position: 'relative', background: heroBg, padding: '0', overflow: 'hidden' }}>
          {hotel_images.length > 0 && (
            <div style={{ position: 'absolute', inset: 0, opacity: 0.15 }}>
              <img src={hotel_images[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}
          <div style={{ position: 'relative', maxWidth: '760px', margin: '0 auto', padding: '64px 24px 52px', textAlign: 'center' }}>
            <p style={{ color: theme.accentColor, letterSpacing: '0.2em', fontSize: '12px', textTransform: 'uppercase', marginBottom: '16px', fontFamily: theme.bodyFont }}>
              You are cordially invited
            </p>
            <h1 style={{ fontFamily: theme.headingFont, fontSize: 'clamp(32px, 6vw, 52px)', fontWeight: 700, color: theme.heroText, margin: '0 0 8px', lineHeight: 1.15 }}>
              {event.name}
            </h1>
            <WeddingDivider />
            <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
              {event.venue_name && (
                <p style={{ color: theme.heroMuted, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapPin style={{ width: '14px', height: '14px' }} /> {event.venue_name}
                </p>
              )}
              <p style={{ color: theme.heroMuted, fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CalendarDays style={{ width: '14px', height: '14px' }} /> {event.start_date} — {event.end_date}
              </p>
              <p style={{ color: isDeadlineSoon ? '#fde68a' : theme.heroMuted, fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Clock style={{ width: '13px', height: '13px' }} />
                Book before {bookingDeadline.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                {isDeadlineSoon && ' · Closing soon'}
              </p>
            </div>
            {event.description && (
              <p style={{ color: theme.heroMuted, fontSize: '14px', maxWidth: '540px', margin: '20px auto 0', lineHeight: 1.6, fontStyle: 'italic', fontFamily: theme.headingFont }}>
                {event.description}
              </p>
            )}
          </div>
        </div>

        <div style={{ maxWidth: '760px', margin: '0 auto', padding: '40px 20px' }}>
          {/* Hotel images */}
          {hotel_images.length > 1 && (
            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '28px' }}>
              {hotel_images.slice(0, 5).map((url, i) => (
                <img key={i} src={url} alt="" style={{ height: '120px', width: '180px', objectFit: 'cover', borderRadius: '2px', flexShrink: 0 }} />
              ))}
            </div>
          )}

          {/* Hotel card */}
          {(hotel_name || hotel_rating || hotel_address) && (
            <div style={{ background: '#fffbf2', border: '1px solid #e8d5a3', borderRadius: '4px', padding: '20px', marginBottom: '28px' }}>
              <WeddingDivider />
              <div style={{ textAlign: 'center', margin: '12px 0' }}>
                {hotel_name && <p style={{ fontFamily: theme.headingFont, fontSize: '20px', fontWeight: 600, color: theme.primaryColor, margin: 0 }}>{hotel_name}</p>}
                {hotel_rating && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#b8901a', fontSize: '12px', marginTop: '4px' }}>
                    <Star style={{ width: '12px', height: '12px', fill: '#C9A84C', stroke: '#C9A84C' }} /> {hotel_rating}
                  </span>
                )}
                {hotel_address && <p style={{ fontSize: '13px', color: '#9a7a5a', marginTop: '6px' }}>{hotel_address}</p>}
              </div>
              {hotel_description && <p style={{ fontSize: '13px', color: '#7a6040', textAlign: 'center', lineHeight: 1.6, fontStyle: 'italic', fontFamily: theme.headingFont }}>{hotel_description}</p>}
              <WeddingDivider />
            </div>
          )}

          {/* Packages */}
          <div>
            <div style={{ textAlign: 'center', marginBottom: '24px' }}>
              <p style={{ fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase', color: theme.accentColor, marginBottom: '6px' }}>Accommodation</p>
              <h2 style={{ fontFamily: theme.headingFont, fontSize: '28px', fontWeight: 700, color: theme.primaryColor, margin: 0 }}>Select Your Room</h2>
              <WeddingDivider />
            </div>
            {packages.length === 0 ? (
              <p style={{ color: '#9a7a5a', textAlign: 'center' }}>No packages available at this time.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
                {packages.map((pkg) => (
                  <PackageCard key={pkg.id} pkg={pkg} theme={theme} onSelect={handleSelectPackage} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── Conference Layout ─────────────────────────────────────────────────────
  if (theme.key === 'conference') {
    return (
      <div style={{ minHeight: '100vh', background: theme.pageBg, fontFamily: theme.bodyFont }}>
        {/* Top bar */}
        <div style={{ background: theme.primaryColor, height: '4px' }} />
        <div style={{ background: theme.primaryColor, padding: '32px 24px 28px' }}>
          <div style={{ maxWidth: '900px', margin: '0 auto' }}>
            <ConferenceBadge style={{ marginBottom: '12px', display: 'inline-block' }}>
              {isDeadlineSoon ? 'Registration Closing Soon' : 'Open for Registration'}
            </ConferenceBadge>
            <h1 style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 'clamp(22px, 4vw, 36px)', fontWeight: 700, color: '#FFFFFF', margin: '0 0 16px', lineHeight: 1.2 }}>
              {event.name}
            </h1>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px' }}>
              {event.venue_name && (
                <span style={{ color: '#94aec4', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapPin style={{ width: '14px', height: '14px' }} /> {event.venue_name}
                </span>
              )}
              <span style={{ color: '#94aec4', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', fontFamily: "'IBM Plex Mono', monospace" }}>
                <CalendarDays style={{ width: '14px', height: '14px' }} /> {event.start_date} → {event.end_date}
              </span>
              <span style={{ color: isDeadlineSoon ? '#F59E0B' : '#94aec4', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', fontFamily: "'IBM Plex Mono', monospace" }}>
                <Clock style={{ width: '14px', height: '14px' }} />
                Deadline: {bookingDeadline.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </div>
          </div>
        </div>
        {/* Amber rule */}
        <div style={{ height: '3px', background: theme.accentColor }} />

        <div style={{ maxWidth: '900px', margin: '0 auto', padding: '36px 20px' }}>
          {event.description && (
            <p style={{ color: '#475569', fontSize: '14px', lineHeight: 1.7, marginBottom: '32px', borderLeft: '3px solid #E2E8F0', paddingLeft: '16px' }}>{event.description}</p>
          )}

          {/* Hotel images */}
          {hotel_images.length > 0 && (
            <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', marginBottom: '28px' }}>
              {hotel_images.slice(0, 5).map((url, i) => (
                <img key={i} src={url} alt="" style={{ height: '110px', width: '170px', objectFit: 'cover', flexShrink: 0, borderRadius: '2px' }} />
              ))}
            </div>
          )}

          {/* Hotel info */}
          {(hotel_name || hotel_rating || hotel_address) && (
            <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderLeft: `4px solid ${theme.primaryColor}`, padding: '16px 20px', marginBottom: '28px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {hotel_name && <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 700, fontSize: '15px', color: theme.primaryColor }}>{hotel_name}</span>}
                {hotel_rating && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontFamily: "'IBM Plex Mono', monospace", color: '#92400e', background: '#FEF3C7', padding: '2px 8px' }}>
                    <Star style={{ width: '11px', height: '11px', fill: '#F59E0B', stroke: '#F59E0B' }} /> {hotel_rating}
                  </span>
                )}
              </div>
              {hotel_address && <p style={{ fontSize: '12px', color: '#64748b', marginTop: '6px', display: 'flex', gap: '4px' }}><MapPin style={{ width: '13px', height: '13px', flexShrink: 0, marginTop: '1px' }} /> {hotel_address}</p>}
              {hotel_description && <p style={{ fontSize: '13px', color: '#64748b', marginTop: '8px', lineHeight: 1.6 }}>{hotel_description}</p>}
            </div>
          )}

          {/* Packages */}
          <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '28px' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px', marginBottom: '20px' }}>
              <h2 style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: '16px', fontWeight: 700, color: theme.primaryColor, margin: 0, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Accommodation Packages
              </h2>
              <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: '11px', color: '#94a3b8' }}>
                {packages.length} option{packages.length !== 1 ? 's' : ''} available
              </span>
            </div>
            {packages.length === 0 ? (
              <p style={{ color: '#64748b', fontSize: '13px' }}>No packages available at this time.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '12px' }}>
                {packages.map((pkg) => (
                  <PackageCard key={pkg.id} pkg={pkg} theme={theme} onSelect={handleSelectPackage} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── Retreat Layout ────────────────────────────────────────────────────────
  if (theme.key === 'retreat') {
    return (
      <div style={{ minHeight: '100vh', background: theme.pageBg, fontFamily: theme.bodyFont }}>
        {/* Hero */}
        <div style={{ background: heroBg, padding: '60px 24px 48px', position: 'relative', overflow: 'hidden' }}>
          {hotel_images.length > 0 && (
            <div style={{ position: 'absolute', inset: 0, opacity: 0.12 }}>
              <img src={hotel_images[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}
          {/* Leaf watermark */}
          <div style={{ position: 'absolute', right: '32px', top: '32px', opacity: 0.15 }}>
            <svg width="120" height="140" viewBox="0 0 120 140" fill="none">
              <path d="M20 120 Q60 20 100 20 Q100 60 60 120 Q40 120 20 120Z" fill="white" />
              <path d="M20 120 L60 60" stroke="white" strokeWidth="2" />
              <path d="M60 60 L55 40" stroke="white" strokeWidth="1.5" />
              <path d="M60 60 L75 45" stroke="white" strokeWidth="1.5" />
            </svg>
          </div>
          <div style={{ maxWidth: '760px', margin: '0 auto', position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px' }}>
              <RetreatLeafAccent />
              <p style={{ color: theme.accentColor, fontSize: '13px', fontWeight: 600, letterSpacing: '0.04em' }}>Private Offsite</p>
            </div>
            <h1 style={{ fontFamily: theme.headingFont, fontSize: 'clamp(28px, 5vw, 46px)', fontWeight: 600, color: '#F0F7EC', margin: '0 0 20px', lineHeight: 1.2 }}>
              {event.name}
            </h1>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
              {event.venue_name && (
                <span style={{ color: '#b8d9a0', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapPin style={{ width: '14px', height: '14px' }} /> {event.venue_name}
                </span>
              )}
              <span style={{ color: '#b8d9a0', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CalendarDays style={{ width: '14px', height: '14px' }} /> {event.start_date} – {event.end_date}
              </span>
              <span style={{ color: isDeadlineSoon ? '#fde68a' : '#b8d9a0', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Clock style={{ width: '14px', height: '14px' }} />
                RSVP by {bookingDeadline.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                {isDeadlineSoon && ' — Closing soon!'}
              </span>
            </div>
            {event.description && (
              <p style={{ color: '#c8e6b5', fontSize: '14px', marginTop: '16px', lineHeight: 1.6, maxWidth: '540px' }}>{event.description}</p>
            )}
          </div>
        </div>

        <div style={{ maxWidth: '760px', margin: '0 auto', padding: '36px 20px' }}>
          {/* Hotel images */}
          {hotel_images.length > 1 && (
            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', marginBottom: '28px' }}>
              {hotel_images.slice(0, 5).map((url, i) => (
                <img key={i} src={url} alt="" style={{ height: '120px', width: '180px', objectFit: 'cover', borderRadius: '12px', flexShrink: 0 }} />
              ))}
            </div>
          )}

          {(hotel_name || hotel_address) && (
            <div style={{ background: theme.cardBg, border: theme.cardBorder, borderRadius: theme.cardRadius, padding: '20px', marginBottom: '28px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <div style={{ width: '40px', height: '40px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <RetreatLeafAccent />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {hotel_name && <p style={{ fontFamily: theme.headingFont, fontSize: '18px', fontWeight: 600, color: theme.primaryColor, margin: 0 }}>{hotel_name}</p>}
                  {hotel_rating && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#4b7c3a', background: '#e8f5e1', padding: '2px 8px', borderRadius: '999px', fontSize: '11px' }}>
                      <Star style={{ width: '11px', height: '11px', fill: '#8FC45B', stroke: '#8FC45B' }} /> {hotel_rating}
                    </span>
                  )}
                </div>
                {hotel_address && <p style={{ fontSize: '13px', color: '#4b7c3a', marginTop: '4px' }}>{hotel_address}</p>}
                {hotel_description && <p style={{ fontSize: '13px', color: '#5a7a4a', marginTop: '8px', lineHeight: 1.6 }}>{hotel_description}</p>}
              </div>
            </div>
          )}

          {/* Packages */}
          <div>
            <h2 style={{ fontFamily: theme.headingFont, fontSize: '24px', fontWeight: 600, color: theme.primaryColor, margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Users style={{ width: '20px', height: '20px' }} /> Stay Options
            </h2>
            {packages.length === 0 ? (
              <p style={{ color: '#5a7a4a' }}>No packages available at this time.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '14px' }}>
                {packages.map((pkg) => (
                  <PackageCard key={pkg.id} pkg={pkg} theme={theme} onSelect={handleSelectPackage} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── Trip Layout ───────────────────────────────────────────────────────────
  if (theme.key === 'trip') {
    return (
      <div style={{ minHeight: '100vh', background: theme.pageBg, fontFamily: theme.bodyFont }}>
        {/* Hero */}
        <div style={{ background: heroBg, padding: '56px 24px 48px', position: 'relative', overflow: 'hidden' }}>
          {hotel_images.length > 0 && (
            <div style={{ position: 'absolute', inset: 0, opacity: 0.15 }}>
              <img src={hotel_images[0]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}
          {/* Decorative map-pin cluster */}
          <div style={{ position: 'absolute', right: '40px', top: '30px', opacity: 0.2, display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
            {[32, 24, 40, 28].map((h, i) => (
              <div key={i} style={{ width: '18px', height: `${h}px`, background: 'white', borderRadius: '4px 4px 0 0' }} />
            ))}
          </div>
          <div style={{ maxWidth: '760px', margin: '0 auto', position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '12px' }}>
              <TripMapPin />
              <span style={{ color: '#ffd4be', fontSize: '13px', fontWeight: 600, fontFamily: theme.headingFont, letterSpacing: '0.04em' }}>Group Booking</span>
            </div>
            <h1 style={{ fontFamily: theme.headingFont, fontSize: 'clamp(28px, 6vw, 52px)', fontWeight: 800, color: '#FFFFFF', margin: '0 0 20px', lineHeight: 1.1 }}>
              {event.name}
            </h1>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
              {event.venue_name && (
                <span style={{ background: 'rgba(255,255,255,0.15)', color: 'white', padding: '4px 12px', borderRadius: '999px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', backdropFilter: 'blur(4px)' }}>
                  <MapPin style={{ width: '13px', height: '13px' }} /> {event.venue_name}
                </span>
              )}
              <span style={{ background: 'rgba(255,255,255,0.15)', color: 'white', padding: '4px 12px', borderRadius: '999px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', backdropFilter: 'blur(4px)' }}>
                <CalendarDays style={{ width: '13px', height: '13px' }} /> {event.start_date} → {event.end_date}
              </span>
              <span style={{ background: isDeadlineSoon ? 'rgba(255,220,0,0.2)' : 'rgba(255,255,255,0.15)', color: isDeadlineSoon ? '#fde68a' : 'white', padding: '4px 12px', borderRadius: '999px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px', backdropFilter: 'blur(4px)' }}>
                <Clock style={{ width: '13px', height: '13px' }} />
                Book by {bookingDeadline.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                {isDeadlineSoon && ' ⚡'}
              </span>
            </div>
            {event.description && (
              <p style={{ color: '#ffd4be', fontSize: '14px', marginTop: '16px', lineHeight: 1.6, maxWidth: '500px' }}>{event.description}</p>
            )}
          </div>
        </div>

        <div style={{ maxWidth: '760px', margin: '0 auto', padding: '36px 20px' }}>
          {/* Hotel images */}
          {hotel_images.length > 0 && (
            <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', marginBottom: '28px' }}>
              {hotel_images.slice(0, 5).map((url, i) => (
                <img key={i} src={url} alt="" style={{ height: '130px', width: '200px', objectFit: 'cover', borderRadius: '10px', flexShrink: 0 }} />
              ))}
            </div>
          )}

          {(hotel_name || hotel_address) && (
            <div style={{ background: '#FFFFFF', border: theme.cardBorder, borderRadius: theme.cardRadius, padding: '18px 20px', marginBottom: '28px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                <TripMapPin />
                {hotel_name && <span style={{ fontFamily: theme.headingFont, fontSize: '17px', fontWeight: 700, color: theme.primaryColor }}>{hotel_name}</span>}
                {hotel_rating && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#C85A2B', background: '#fff3ee', padding: '2px 8px', borderRadius: '999px', fontSize: '11px' }}>
                    <Star style={{ width: '11px', height: '11px', fill: '#C85A2B', stroke: '#C85A2B' }} /> {hotel_rating}
                  </span>
                )}
              </div>
              {hotel_address && <p style={{ fontSize: '13px', color: '#6b7280', marginLeft: '28px' }}>{hotel_address}</p>}
              {hotel_description && <p style={{ fontSize: '13px', color: '#6b7280', marginTop: '10px', lineHeight: 1.6 }}>{hotel_description}</p>}
            </div>
          )}

          {/* Packages */}
          <div>
            <h2 style={{ fontFamily: theme.headingFont, fontSize: '26px', fontWeight: 800, color: theme.primaryColor, margin: '0 0 16px' }}>
              Pick Your Room
            </h2>
            {packages.length === 0 ? (
              <p style={{ color: '#6b7280' }}>No packages available at this time.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '14px' }}>
                {packages.map((pkg) => (
                  <PackageCard key={pkg.id} pkg={pkg} theme={theme} onSelect={handleSelectPackage} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── Default Layout ────────────────────────────────────────────────────────
  const brandStyle = {
    '--brand-primary': event.primary_color || '#6d28d9',
    '--brand-secondary': event.secondary_color || '#4c1d95',
  } as React.CSSProperties

  return (
    <div className="min-h-screen bg-background" style={brandStyle}>
      <div
        className="relative border-b"
        style={{ background: heroBg }}
      >
        {hotel_images.length > 0 && (
          <div className="absolute inset-0 overflow-hidden opacity-20">
            <img src={hotel_images[0]} alt="" className="h-full w-full object-cover" />
          </div>
        )}
        <div className="relative mx-auto max-w-4xl px-4 py-12">
          <h1 className="text-3xl font-bold">{event.name}</h1>
          {event.venue_name && (
            <p className="mt-2 flex items-center gap-1.5 text-muted-foreground">
              <MapPin className="h-4 w-4" /> {event.venue_name}
            </p>
          )}
          <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
            <CalendarDays className="h-4 w-4" />
            {event.start_date} → {event.end_date}
          </p>
          <p className={`mt-1 flex items-center gap-1.5 text-sm ${isDeadlineSoon ? 'text-amber-600' : 'text-muted-foreground'}`}>
            <Clock className="h-4 w-4" />
            Book before {bookingDeadline.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            {isDeadlineSoon && ' · Closing soon!'}
          </p>
          {event.description && (
            <p className="mt-3 text-sm text-muted-foreground max-w-xl">{event.description}</p>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 py-8 space-y-8">
        {hotel_images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {hotel_images.slice(0, 5).map((url, i) => (
              <img key={i} src={url} alt="" className="h-32 w-48 rounded-md object-cover shrink-0" />
            ))}
          </div>
        )}

        {(hotel_name || hotel_rating || hotel_address) && (
          <div className="rounded-xl border bg-card p-4 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              {hotel_name && <p className="font-semibold text-base">{hotel_name}</p>}
              {hotel_rating && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 text-xs">
                  <Star className="h-3 w-3 fill-amber-500 stroke-amber-500" /> {hotel_rating}
                </span>
              )}
            </div>
            {hotel_address && (
              <p className="text-sm text-muted-foreground flex items-start gap-1.5">
                <MapPin className="h-4 w-4 mt-0.5 shrink-0" /> {hotel_address}
              </p>
            )}
            {hotel_description && <p className="text-sm text-muted-foreground">{hotel_description}</p>}
          </div>
        )}

        <div>
          <div className="mb-4 flex items-center gap-2">
            <Users className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-lg font-semibold">Available Packages</h2>
          </div>
          {packages.length === 0 ? (
            <p className="text-muted-foreground text-sm">No packages available at this time.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {packages.map((pkg) => (
                <PackageCard key={pkg.id} pkg={pkg} theme={theme} onSelect={handleSelectPackage} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
