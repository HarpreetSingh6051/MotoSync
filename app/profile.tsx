import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useRouter, type Href } from 'expo-router'
import { Bike, ChevronLeft, Lock, ShieldCheck, Trash2 } from 'lucide-react-native'
import * as ImagePicker from 'expo-image-picker'
import {
  Avatar,
  BottomSheet,
  GlassCard,
  Pill,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  Skeleton,
} from '@/components/ui'
import { Colors, Radii, Spacing, TouchTargets, Typography } from '@/theme/tokens'
import { riderRequest } from '@/lib/riderApi'
import { signOut } from '@/lib/riderAuth'
import { useRiderSession } from '@/context/RiderSession'
import { useSound } from '@/context/SoundContext'
import { triggerHaptic } from '@/lib/haptics'

interface GarageBike {
  id: string
  make: string
  model: string
  year: number
  color: string
  plate: string
  photoUrl: string | null
  isPrimary: boolean
}

interface RiderPreferences {
  soundEnabled: boolean
  soundVolume: number
  hapticsEnabled: boolean
  units: 'km' | 'mi'
  mapStyle: 'dark' | 'satellite'
  notificationsEnabled: boolean
}

interface RiderBadge {
  id: string
  label: string
  unlocked: boolean
  description: string
}

interface ProfileResponse {
  id: string
  fullName: string
  email: string | null
  avatarUrl: string | null
  city: string | null
  isGuest: boolean
  riderLevel: string
  stats: {
    ridesCount: number
    totalKm: number
    totalHours: number
    riderLevel: string
  }
  bikes: GarageBike[]
  primaryBike: GarageBike | null
  badges: RiderBadge[]
  preferences: RiderPreferences
}

const DEFAULT_PREFS: RiderPreferences = {
  soundEnabled: false,
  soundVolume: 0.25,
  hapticsEnabled: true,
  units: 'km',
  mapStyle: 'dark',
  notificationsEnabled: true,
}

export default function ProfileScreen() {
  const router = useRouter()
  const { session, guest } = useRiderSession()
  const { isPlaying, play, pause } = useSound()

  const [data, setData] = useState<ProfileResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [prefs, setPrefs] = useState<RiderPreferences>(DEFAULT_PREFS)

  const [bikeSheetOpen, setBikeSheetOpen] = useState(false)
  const [editingBikeId, setEditingBikeId] = useState<string | null>(null)
  const [make, setMake] = useState('')
  const [model, setModel] = useState('')
  const [year, setYear] = useState('2024')
  const [color, setColor] = useState('')
  const [plate, setPlate] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [savingBike, setSavingBike] = useState(false)
  const [bikeError, setBikeError] = useState<string | null>(null)

  const [deletingAccount, setDeletingAccount] = useState(false)

  const loadProfile = useCallback(async () => {
    if (!session) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await riderRequest<ProfileResponse>('/users/me')
      setData(res)
      setPrefs(res.preferences ?? DEFAULT_PREFS)
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Could not load rider profile.',
      )
    } finally {
      setLoading(false)
    }
  }, [session])

  useEffect(() => {
    void loadProfile()
  }, [loadProfile])

  const openAddBike = () => {
    triggerHaptic('selection')
    setEditingBikeId(null)
    setMake('')
    setModel('')
    setYear('2024')
    setColor('')
    setPlate('')
    setPhotoUrl(null)
    setBikeError(null)
    setBikeSheetOpen(true)
  }

  const openEditBike = (bike: GarageBike) => {
    triggerHaptic('selection')
    setEditingBikeId(bike.id)
    setMake(bike.make)
    setModel(bike.model)
    setYear(String(bike.year))
    setColor(bike.color)
    setPlate(bike.plate)
    setPhotoUrl(bike.photoUrl)
    setBikeError(null)
    setBikeSheetOpen(true)
  }

  const handlePickBikePhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!perm.granted) {
        setBikeError('Photo library permission is needed to attach a bike photo.')
        return
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        allowsEditing: true,
      })
      if (!res.canceled && res.assets[0]?.uri) {
        setPhotoUrl(res.assets[0].uri)
      }
    } catch {
      setBikeError('Could not pick photo.')
    }
  }

  const handleSaveBike = async () => {
    const parsedYear = Number(year)
    if (!make.trim() || !model.trim()) {
      setBikeError('Enter both make and model.')
      return
    }
    if (!Number.isInteger(parsedYear) || parsedYear < 1950 || parsedYear > 2035) {
      setBikeError('Enter a valid year (1950-2035).')
      return
    }
    setSavingBike(true)
    setBikeError(null)
    try {
      if (editingBikeId) {
        await riderRequest(
          `/garage/bikes/${editingBikeId}`,
          {
            make: make.trim(),
            model: model.trim(),
            year: parsedYear,
            color: color.trim() || 'Matte Black',
            plate: plate.trim(),
            photoUrl: photoUrl ?? undefined,
          },
          'PATCH',
        )
      } else {
        await riderRequest(
          '/garage/bikes',
          {
            make: make.trim(),
            model: model.trim(),
            year: parsedYear,
            color: color.trim() || 'Matte Black',
            plate: plate.trim(),
            photoUrl: photoUrl ?? undefined,
          },
          'POST',
        )
      }
      triggerHaptic('success')
      setBikeSheetOpen(false)
      setNotice(editingBikeId ? 'Bike updated.' : 'Bike added to garage.')
      await loadProfile()
    } catch (err: unknown) {
      setBikeError(err instanceof Error ? err.message : 'Could not save bike.')
    } finally {
      setSavingBike(false)
    }
  }

  const handleSetPrimary = async (bikeId: string) => {
    triggerHaptic('selection')
    try {
      await riderRequest(`/garage/bikes/${bikeId}/primary`, {}, 'POST')
      triggerHaptic('success')
      setNotice('Primary bike updated.')
      await loadProfile()
    } catch (err: unknown) {
      setNotice(
        err instanceof Error ? err.message : 'Could not update primary bike.',
      )
    }
  }

  const handleDeleteBike = async (bikeId: string) => {
    triggerHaptic('warning')
    try {
      await riderRequest(`/garage/bikes/${bikeId}`, undefined, 'DELETE')
      setNotice('Bike removed from garage.')
      await loadProfile()
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Could not remove bike.')
    }
  }

  const updatePref = async <K extends keyof RiderPreferences>(
    key: K,
    value: RiderPreferences[K],
  ) => {
    const prev = prefs
    const next = { ...prefs, [key]: value }
    setPrefs(next)
    if (key === 'soundEnabled') {
      if (value && !isPlaying) {
        await play()
      } else if (!value && isPlaying) {
        await pause()
      }
    }
    if (next.hapticsEnabled) {
      triggerHaptic('selection')
    }
    try {
      await riderRequest('/users/me/preferences', { [key]: value }, 'PATCH')
    } catch {
      setPrefs(prev)
      setNotice('Could not save preference.')
    }
  }

  const handleSignOut = async () => {
    triggerHaptic('selection')
    await signOut()
    router.replace('/auth' as Href)
  }

  const handleDeleteAccount = () => {
    const confirmDelete = async () => {
      setDeletingAccount(true)
      try {
        await riderRequest('/users/me', undefined, 'DELETE')
        await signOut()
        router.replace('/auth' as Href)
      } catch (err: unknown) {
        setNotice(
          err instanceof Error ? err.message : 'Could not delete account.',
        )
      } finally {
        setDeletingAccount(false)
      }
    }

    Alert.alert(
      'Delete account',
      'This removes your rider profile and garage data.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void confirmDelete() },
      ],
    )
  }

  const isGuestAccount = Boolean(data?.isGuest ?? guest)
  const unitsLabel = prefs.units === 'mi' ? 'mi' : 'km'
  const distanceValue =
    prefs.units === 'mi'
      ? Math.round((data?.stats.totalKm ?? 0) * 0.621371)
      : (data?.stats.totalKm ?? 0)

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
        <Text style={styles.topTitle}>Rider Profile & Garage</Text>
        <View style={styles.topSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <View style={styles.sectionGap}>
            <Skeleton height={116} borderRadius={Radii.card} />
            <Skeleton height={140} borderRadius={Radii.card} />
            <Skeleton height={120} borderRadius={Radii.card} />
          </View>
        ) : error ? (
          <GlassCard style={styles.stateCard}>
            <Text style={styles.errorTitle}>Could not load profile</Text>
            <Text style={styles.bodyText} numberOfLines={2}>
              {error}
            </Text>
            <SecondaryButton title="Retry" onPress={loadProfile} />
          </GlassCard>
        ) : (
          <View style={styles.sectionGap}>
            {!!notice && (
              <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
                {notice}
              </Text>
            )}

            {isGuestAccount && (
              <GlassCard style={styles.guestBanner}>
                <View style={styles.guestBannerRow}>
                  <View style={styles.guestBannerCopy}>
                    <Text style={styles.cardTitle}>Guest Rider Session</Text>
                    <Text style={styles.bodyText} numberOfLines={2}>
                      Upgrade to keep your garage, rides, and badges safe.
                    </Text>
                  </View>
                  <PrimaryButton
                    title="Upgrade"
                    onPress={() => router.push('/auth' as Href)}
                    style={styles.compactBtn}
                  />
                </View>
              </GlassCard>
            )}

            <GlassCard style={styles.headerCard}>
              <View style={styles.headerRow}>
                <Avatar
                  name={data?.fullName || session?.user.name || 'Rider'}
                  uri={data?.avatarUrl}
                  size="lg"
                />
                <View style={styles.headerInfo}>
                  <Text style={styles.riderName} numberOfLines={1}>
                    {data?.fullName || session?.user.name || 'Rider'}
                  </Text>
                  <Text style={styles.riderMeta} numberOfLines={1}>
                    {data?.email || (isGuestAccount ? 'Guest account' : 'MotoSync Rider')}
                  </Text>
                  <View style={styles.levelBadgeRow}>
                    <Pill
                      label={data?.riderLevel || 'Active Rider'}
                      tone="green"
                      size="sm"
                    />
                  </View>
                </View>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>{data?.stats.ridesCount ?? 0}</Text>
                  <Text style={styles.statLabel}>Rides</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>{distanceValue}</Text>
                  <Text style={styles.statLabel}>{unitsLabel}</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statBox}>
                  <Text style={styles.statVal}>{data?.stats.totalHours ?? 0}</Text>
                  <Text style={styles.statLabel}>Hours</Text>
                </View>
              </View>
            </GlassCard>

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Garage</Text>
              <SecondaryButton
                title="Add bike"
                onPress={openAddBike}
                style={styles.compactBtn}
              />
            </View>

            {!data?.bikes.length ? (
              <GlassCard style={styles.stateCard}>
                <Text style={styles.cardTitle}>No bikes in garage</Text>
                <Text style={styles.bodyText} numberOfLines={2}>
                  Add your motorcycle to display it on pack rides.
                </Text>
                <PrimaryButton
                  title="Add your first bike"
                  onPress={openAddBike}
                />
              </GlassCard>
            ) : (
              data.bikes.map((bike) => (
                <GlassCard key={bike.id} style={styles.bikeCard}>
                  <View style={styles.bikeRow}>
                    {bike.photoUrl ? (
                      <Image
                        source={{ uri: bike.photoUrl }}
                        style={styles.bikeThumb}
                      />
                    ) : (
                      <View style={styles.bikeThumbPlaceholder}>
                        <Bike size={24} color={Colors.lime} />
                      </View>
                    )}
                    <View style={styles.bikeInfo}>
                      <View style={styles.bikeTitleRow}>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {bike.year} {bike.make} {bike.model}
                        </Text>
                        {bike.isPrimary && (
                          <Pill label="Primary" tone="green" size="sm" />
                        )}
                      </View>
                      <Text style={styles.bodyText} numberOfLines={2}>
                        {bike.color}
                        {bike.plate ? ` · ${bike.plate}` : ''}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.bikeActions}>
                    {!bike.isPrimary && (
                      <SecondaryButton
                        title="Set primary"
                        onPress={() => handleSetPrimary(bike.id)}
                        style={styles.compactBtn}
                      />
                    )}
                    <SecondaryButton
                      title="Edit"
                      onPress={() => openEditBike(bike)}
                      style={styles.compactBtn}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${bike.make} ${bike.model}`}
                      onPress={() => handleDeleteBike(bike.id)}
                      style={styles.iconDeleteBtn}
                    >
                      <Trash2 size={18} color={Colors.red} />
                    </Pressable>
                  </View>
                </GlassCard>
              ))
            )}

            <Text style={styles.sectionTitle}>Badges</Text>
            <View style={styles.badgesGrid}>
              {(data?.badges ?? []).map((badge) => (
                <GlassCard
                  key={badge.id}
                  style={[
                    styles.badgeCard,
                    !badge.unlocked && styles.badgeLocked,
                  ]}
                >
                  {badge.unlocked ? (
                    <ShieldCheck size={20} color={Colors.lime} />
                  ) : (
                    <Lock size={20} color={Colors.textMuted} />
                  )}
                  <Text style={styles.badgeLabel} numberOfLines={1}>
                    {badge.label}
                  </Text>
                  <Text style={styles.badgeDesc} numberOfLines={2}>
                    {badge.description}
                  </Text>
                </GlassCard>
              ))}
            </View>

            <Text style={styles.sectionTitle}>Preferences</Text>
            <GlassCard style={styles.prefsCard}>
              <View style={styles.prefRow}>
                <View style={styles.prefTextCol}>
                  <Text style={styles.prefLabel}>Ride sound (25% fade)</Text>
                  <Text style={styles.prefSub} numberOfLines={1}>
                    Off by default · fades smoothly to 25%
                  </Text>
                </View>
                <Switch
                  value={prefs.soundEnabled}
                  onValueChange={(v) => void updatePref('soundEnabled', v)}
                  trackColor={{ false: Colors.cardHover, true: Colors.lime }}
                  thumbColor={Colors.text}
                />
              </View>

              <View style={styles.prefDivider} />

              <View style={styles.prefRow}>
                <View style={styles.prefTextCol}>
                  <Text style={styles.prefLabel}>Haptic feedback</Text>
                  <Text style={styles.prefSub} numberOfLines={1}>
                    Tactile confirmation on alerts
                  </Text>
                </View>
                <Switch
                  value={prefs.hapticsEnabled}
                  onValueChange={(v) => void updatePref('hapticsEnabled', v)}
                  trackColor={{ false: Colors.cardHover, true: Colors.lime }}
                  thumbColor={Colors.text}
                />
              </View>

              <View style={styles.prefDivider} />

              <View style={styles.prefRow}>
                <View style={styles.prefTextCol}>
                  <Text style={styles.prefLabel}>Notifications</Text>
                  <Text style={styles.prefSub} numberOfLines={1}>
                    Pack invites, hazards, and settlements
                  </Text>
                </View>
                <Switch
                  value={prefs.notificationsEnabled}
                  onValueChange={(v) => void updatePref('notificationsEnabled', v)}
                  trackColor={{ false: Colors.cardHover, true: Colors.lime }}
                  thumbColor={Colors.text}
                />
              </View>

              <View style={styles.prefDivider} />

              <View style={styles.prefRow}>
                <Text style={styles.prefLabel}>Distance units</Text>
                <View style={styles.chipRow}>
                  {(['km', 'mi'] as const).map((u) => (
                    <Pressable
                      key={u}
                      accessibilityRole="button"
                      onPress={() => void updatePref('units', u)}
                      style={[
                        styles.toggleChip,
                        prefs.units === u && styles.toggleChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.toggleChipText,
                          prefs.units === u && styles.toggleChipTextActive,
                        ]}
                      >
                        {u.toUpperCase()}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.prefDivider} />

              <View style={styles.prefRow}>
                <Text style={styles.prefLabel}>Map style</Text>
                <View style={styles.chipRow}>
                  {(['dark', 'satellite'] as const).map((m) => (
                    <Pressable
                      key={m}
                      accessibilityRole="button"
                      onPress={() => void updatePref('mapStyle', m)}
                      style={[
                        styles.toggleChip,
                        prefs.mapStyle === m && styles.toggleChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.toggleChipText,
                          prefs.mapStyle === m && styles.toggleChipTextActive,
                        ]}
                      >
                        {m === 'dark' ? 'Dark' : 'Satellite'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </GlassCard>

            <Text style={styles.sectionTitle}>Account</Text>
            <View style={styles.accountActions}>
              <SecondaryButton title="Sign out" onPress={handleSignOut} />
              <Pressable
                accessibilityRole="button"
                disabled={deletingAccount}
                onPress={handleDeleteAccount}
                style={styles.deleteAccountBtn}
              >
                <Text style={styles.deleteAccountText}>
                  {deletingAccount ? 'Deleting account...' : 'Delete account'}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>

      <BottomSheet
        visible={bikeSheetOpen}
        onClose={() => setBikeSheetOpen(false)}
      >
        <View style={styles.sheetBody}>
          <Text style={styles.sectionTitle}>
            {editingBikeId ? 'Edit bike' : 'Add bike'}
          </Text>
          {!!bikeError && <Text style={styles.errorText}>{bikeError}</Text>}
          <TextInput
            value={make}
            onChangeText={setMake}
            placeholder="Make (e.g. Royal Enfield)"
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
          />
          <TextInput
            value={model}
            onChangeText={setModel}
            placeholder="Model (e.g. Interceptor 650)"
            placeholderTextColor={Colors.textMuted}
            style={styles.input}
          />
          <View style={styles.twoCol}>
            <TextInput
              value={year}
              onChangeText={setYear}
              placeholder="Year"
              keyboardType="number-pad"
              placeholderTextColor={Colors.textMuted}
              style={[styles.input, styles.halfInput]}
            />
            <TextInput
              value={color}
              onChangeText={setColor}
              placeholder="Color"
              placeholderTextColor={Colors.textMuted}
              style={[styles.input, styles.halfInput]}
            />
          </View>
          <TextInput
            value={plate}
            onChangeText={setPlate}
            placeholder="License plate (optional)"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="characters"
            style={styles.input}
          />

          <View style={styles.photoRow}>
            <SecondaryButton
              title={photoUrl ? 'Change photo' : 'Attach bike photo'}
              onPress={handlePickBikePhoto}
              style={styles.compactBtn}
            />
            {photoUrl && (
              <Pressable onPress={() => setPhotoUrl(null)}>
                <Text style={styles.removePhotoText}>Remove</Text>
              </Pressable>
            )}
          </View>

          <PrimaryButton
            title={savingBike ? 'Saving...' : 'Save bike'}
            loading={savingBike}
            onPress={handleSaveBike}
          />
        </View>
      </BottomSheet>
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
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  sectionGap: {
    gap: Spacing.md,
  },
  noticeText: {
    ...Typography.caption,
    color: Colors.lime,
  },
  stateCard: {
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  errorTitle: {
    ...Typography.headline,
    color: Colors.red,
  },
  guestBanner: {
    padding: Spacing.md,
    borderColor: Colors.lime,
    borderWidth: 1,
  },
  guestBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  guestBannerCopy: {
    flex: 1,
    gap: Spacing.xs,
  },
  compactBtn: {
    paddingHorizontal: Spacing.md,
    minHeight: TouchTargets.minTouch,
  },
  headerCard: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  headerInfo: {
    flex: 1,
    gap: 2,
  },
  riderName: {
    ...Typography.title,
    color: Colors.text,
  },
  riderMeta: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  levelBadgeRow: {
    marginTop: Spacing.xs,
    flexDirection: 'row',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  statBox: {
    alignItems: 'center',
    gap: 2,
  },
  statVal: {
    ...Typography.title,
    color: Colors.text,
  },
  statLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: Colors.border,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...Typography.headline,
    color: Colors.text,
  },
  cardTitle: {
    ...Typography.headline,
    color: Colors.text,
  },
  bodyText: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  bikeCard: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  bikeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  bikeThumb: {
    width: 56,
    height: 56,
    borderRadius: Radii.md,
    backgroundColor: Colors.surface,
  },
  bikeThumbPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: Radii.md,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bikeInfo: {
    flex: 1,
    gap: 4,
  },
  bikeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  bikeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconDeleteBtn: {
    marginLeft: 'auto',
    width: TouchTargets.minTouch,
    height: TouchTargets.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  badgeCard: {
    width: '48%',
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  badgeLocked: {
    opacity: 0.55,
  },
  badgeLabel: {
    ...Typography.headline,
    color: Colors.text,
  },
  badgeDesc: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  prefsCard: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TouchTargets.minTouch,
    gap: Spacing.sm,
  },
  prefTextCol: {
    flex: 1,
    gap: 2,
  },
  prefLabel: {
    ...Typography.body,
    color: Colors.text,
  },
  prefSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  prefDivider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  chipRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  toggleChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  toggleChipActive: {
    borderColor: Colors.lime,
    backgroundColor: Colors.blueSoft,
  },
  toggleChipText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  toggleChipTextActive: {
    color: Colors.lime,
    fontWeight: '700',
  },
  accountActions: {
    gap: Spacing.sm,
  },
  deleteAccountBtn: {
    minHeight: TouchTargets.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAccountText: {
    ...Typography.body,
    color: Colors.red,
    fontWeight: '600',
  },
  sheetBody: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  errorText: {
    ...Typography.caption,
    color: Colors.red,
  },
  input: {
    ...Typography.body,
    color: Colors.text,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    minHeight: TouchTargets.minTouch,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  halfInput: {
    flex: 1,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  removePhotoText: {
    ...Typography.caption,
    color: Colors.red,
  },
})
