import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { Calendar, ChevronLeft, MapPin, QrCode, Users, X } from 'lucide-react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import {
  GlassCard,
  Pill,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  Skeleton,
} from '@/components/ui'
import { Colors, Radii, Spacing, TouchTargets, Typography } from '@/theme/tokens'
import { riderRequest } from '@/lib/riderApi'
import { triggerHaptic } from '@/lib/haptics'

interface PackPreview {
  rideId: string
  title: string
  status: string
  startTime: string
  meetupLabel: string
  riderCount: number
  maxRiders: number
}

const SHORT_CODE_LENGTH = 8
const UNAMBIGUOUS_CHAR_RE = /[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g

function extractInviteSecret(raw: string): string {
  const trimmed = raw.trim()
  const fromJoin = trimmed.includes('/join/')
    ? trimmed.split('/join/').pop()?.split(/[?#]/)[0] || trimmed
    : trimmed
  const fromParam = fromJoin.includes('code=')
    ? fromJoin.split('code=').pop()?.split('&')[0] || fromJoin
    : fromJoin
  return fromParam.trim()
}

function normalizeShortCode(raw: string): string {
  return extractInviteSecret(raw)
    .toUpperCase()
    .replace(UNAMBIGUOUS_CHAR_RE, '')
    .slice(0, SHORT_CODE_LENGTH)
}

export default function JoinPackScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ code?: string }>()
  const [permission, requestPermission] = useCameraPermissions()

  const [digits, setDigits] = useState<string[]>(
    Array.from({ length: SHORT_CODE_LENGTH }, () => ''),
  )
  const [fullSecret, setFullSecret] = useState<string | null>(null)
  const inputsRef = useRef<(React.ComponentRef<typeof TextInput> | null)[]>([])

  const [preview, setPreview] = useState<PackPreview | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [joining, setJoining] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scannedLock, setScannedLock] = useState(false)

  const activeCode = fullSecret || digits.join('')

  const fetchPreview = useCallback(async (targetSecret: string) => {
    const clean = extractInviteSecret(targetSecret)
    if (clean.length < SHORT_CODE_LENGTH) {
      setPreview(null)
      setErrorMsg(null)
      setErrorCode(null)
      return
    }
    setLoadingPreview(true)
    setErrorMsg(null)
    setErrorCode(null)
    setPreview(null)
    try {
      const data = await riderRequest<PackPreview>(
        `/packs/preview?code=${encodeURIComponent(clean)}`,
      )
      setPreview(data)
      triggerHaptic('success')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid invite code.'
      setErrorMsg(msg)
      if (msg.toLowerCase().includes('already')) setErrorCode('already_joined')
      else if (msg.toLowerCase().includes('full')) setErrorCode('pack_full')
      else if (msg.toLowerCase().includes('expired')) setErrorCode('expired')
      else if (msg.toLowerCase().includes('revoked')) setErrorCode('revoked')
      else setErrorCode('invalid')
      triggerHaptic('warning')
    } finally {
      setLoadingPreview(false)
    }
  }, [])

  useEffect(() => {
    if (params.code) {
      const secret = extractInviteSecret(String(params.code))
      if (secret.length > SHORT_CODE_LENGTH) {
        setFullSecret(secret)
        void fetchPreview(secret)
      } else {
        const clean = normalizeShortCode(secret)
        if (clean.length > 0) {
          setFullSecret(null)
          setDigits(Array.from({ length: SHORT_CODE_LENGTH }, (_, i) => clean[i] ?? ''))
          if (clean.length === SHORT_CODE_LENGTH) {
            void fetchPreview(clean)
          }
        }
      }
    }
  }, [params.code, fetchPreview])

  const handleDigitChange = (index: number, value: string) => {
    const extracted = extractInviteSecret(value)
    if (extracted.length > SHORT_CODE_LENGTH) {
      setFullSecret(extracted)
      void fetchPreview(extracted)
      return
    }

    setFullSecret(null)
    const cleaned = value.toUpperCase().replace(UNAMBIGUOUS_CHAR_RE, '')
    if (cleaned.length > 1) {
      const full = normalizeShortCode(value)
      const next = Array.from({ length: SHORT_CODE_LENGTH }, (_, i) => full[i] ?? '')
      setDigits(next)
      const focusIdx = Math.min(full.length, SHORT_CODE_LENGTH - 1)
      inputsRef.current[focusIdx]?.focus()
      if (full.length === SHORT_CODE_LENGTH) {
        void fetchPreview(full)
      }
      return
    }

    const next = [...digits]
    next[index] = cleaned
    setDigits(next)
    if (cleaned && index < SHORT_CODE_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus()
    }
    const joined = next.join('')
    if (joined.length === SHORT_CODE_LENGTH) {
      void fetchPreview(joined)
    } else {
      setPreview(null)
      setErrorMsg(null)
      setErrorCode(null)
    }
  }

  const handleKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus()
    }
  }

  const handleOpenScanner = async () => {
    triggerHaptic('selection')
    setScannedLock(false)
    if (!permission?.granted) {
      const res = await requestPermission()
      if (!res.granted) {
        setErrorMsg('Camera permission is required to scan QR codes.')
        return
      }
    }
    setScannerOpen(true)
  }

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (scannedLock) return
    const secret = extractInviteSecret(data)
    if (secret.length >= SHORT_CODE_LENGTH) {
      setScannedLock(true)
      setScannerOpen(false)
      setFullSecret(secret)
      void fetchPreview(secret)
    }
  }

  const handleJoinPack = async () => {
    if (!preview || !activeCode) return
    setJoining(true)
    setErrorMsg(null)
    try {
      const res = await riderRequest<{ ok: boolean; rideId: string }>(
        '/packs/join',
        { code: activeCode },
        'POST',
      )
      triggerHaptic('success')
      router.replace(`/ride/${res.rideId}` as Href)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join pack.')
      triggerHaptic('warning')
    } finally {
      setJoining(false)
    }
  }

  return (
    <ScreenContainer scrollable={false}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={Spacing.sm}
          onPress={() => router.back()}
          style={styles.backBtn}
        >
          <ChevronLeft size={22} color={Colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>Join Pack</Text>
        <View style={styles.topSpacer} />
      </View>

      <View style={styles.container}>
        <Text style={styles.headline}>Enter 8-character invite code</Text>
        <Text style={styles.subtext} numberOfLines={2}>
          Type the 8-character pack code or scan your road captain&apos;s QR invite.
        </Text>

        <View style={styles.codeRow}>
          {digits.map((digit, idx) => (
            <TextInput
              key={idx}
              ref={(el) => {
                inputsRef.current[idx] = el
              }}
              value={digit}
              onChangeText={(val) => handleDigitChange(idx, val)}
              onKeyPress={({ nativeEvent }) => handleKeyPress(idx, nativeEvent.key)}
              maxLength={64}
              autoCapitalize="characters"
              autoCorrect={false}
              keyboardType="default"
              accessibilityLabel={`Invite code character ${idx + 1}`}
              style={[
                styles.codeBox,
                digit ? styles.codeBoxFilled : undefined,
              ]}
            />
          ))}
        </View>

        <SecondaryButton
          title="Scan QR"
          icon={<QrCode size={18} color={Colors.text} />}
          onPress={handleOpenScanner}
        />

        {loadingPreview && (
          <View style={styles.previewWrap}>
            <Skeleton height={160} borderRadius={Radii.card} />
          </View>
        )}

        {!!errorMsg && !loadingPreview && (
          <GlassCard style={styles.errorCard}>
            <Text style={styles.errorTitle}>
              {errorCode === 'pack_full'
                ? 'Pack is full'
                : errorCode === 'expired'
                  ? 'Invite expired'
                  : errorCode === 'revoked'
                    ? 'Invite revoked'
                    : errorCode === 'already_joined'
                      ? 'Already in pack'
                      : 'Invalid invite code'}
            </Text>
            <Text style={styles.subtext} numberOfLines={2}>
              {errorMsg}
            </Text>
            <SecondaryButton
              title="Retry"
              onPress={() => void fetchPreview(activeCode)}
            />
          </GlassCard>
        )}

        {preview && !loadingPreview && (
          <GlassCard style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle} numberOfLines={1}>
                {preview.title}
              </Text>
              <Pill label={preview.status} tone="blue" size="sm" />
            </View>

            <View style={styles.metaRow}>
              <MapPin size={16} color={Colors.textSecondary} />
              <Text style={styles.metaText} numberOfLines={1}>
                {preview.meetupLabel}
              </Text>
            </View>

            <View style={styles.metaRow}>
              <Calendar size={16} color={Colors.textSecondary} />
              <Text style={styles.metaText} numberOfLines={1}>
                {new Date(preview.startTime).toLocaleString()}
              </Text>
            </View>

            <View style={styles.metaRow}>
              <Users size={16} color={Colors.lime} />
              <Text style={styles.metaText}>
                {preview.riderCount} / {preview.maxRiders} riders
              </Text>
            </View>

            <PrimaryButton
              title={joining ? 'Joining...' : 'Join pack'}
              loading={joining}
              onPress={handleJoinPack}
            />
          </GlassCard>
        )}
      </View>

      <Modal
        visible={scannerOpen}
        animationType="slide"
        onRequestClose={() => setScannerOpen(false)}
      >
        <View style={styles.scannerRoot}>
          <CameraView
            style={styles.camera}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={handleBarcodeScanned}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close scanner"
            onPress={() => setScannerOpen(false)}
            style={styles.closeScannerBtn}
          >
            <X size={24} color={Colors.text} />
          </Pressable>
          <View style={styles.scannerCaption}>
            <Text style={styles.scannerText}>Point camera at pack QR code</Text>
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: TouchTargets.minTouch,
    height: TouchTargets.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    ...Typography.headline,
    color: Colors.text,
  },
  topSpacer: {
    width: TouchTargets.minTouch,
  },
  container: {
    flex: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  headline: {
    ...Typography.title,
    color: Colors.text,
  },
  subtext: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  codeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    marginVertical: Spacing.sm,
  },
  codeBox: {
    flex: 1,
    height: TouchTargets.primaryButtonHeight,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    textAlign: 'center',
    ...Typography.headline,
    color: Colors.text,
  },
  codeBoxFilled: {
    borderColor: Colors.lime,
  },
  previewWrap: {
    marginTop: Spacing.sm,
  },
  errorCard: {
    padding: Spacing.lg,
    gap: Spacing.sm,
    borderColor: Colors.redBorder,
    borderWidth: 1,
  },
  errorTitle: {
    ...Typography.headline,
    color: Colors.red,
  },
  previewCard: {
    padding: Spacing.lg,
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  previewTitle: {
    ...Typography.title,
    color: Colors.text,
    flex: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  metaText: {
    ...Typography.body,
    color: Colors.textSecondary,
    flex: 1,
  },
  scannerRoot: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  camera: {
    flex: 1,
  },
  closeScannerBtn: {
    position: 'absolute',
    top: Spacing.xxxl,
    right: Spacing.lg,
    width: TouchTargets.minTouch,
    height: TouchTargets.minTouch,
    borderRadius: Radii.full,
    backgroundColor: Colors.overlayDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scannerCaption: {
    position: 'absolute',
    bottom: Spacing.huge,
    left: Spacing.lg,
    right: Spacing.lg,
    padding: Spacing.md,
    borderRadius: Radii.md,
    backgroundColor: Colors.overlayDark,
    alignItems: 'center',
  },
  scannerText: {
    ...Typography.headline,
    color: Colors.text,
  },
})
