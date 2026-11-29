import { demoMode } from '@/lib/environment'
import React, { useEffect, useMemo, useState } from 'react'
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native'
import { Redirect, useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Camera,
  Image as ImageIcon,
  Plus,
  Receipt,
  CheckCircle2,
  Fuel,
  Coffee,
  Car,
  Wrench,
  Check,
  X,
  ArrowRightLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowDownLeft,
} from 'lucide-react-native'
import {
  Colors,
  Intro,
  Radii,
  Spacing,
  TypeScale,
  Typography,
  TouchTargets,
  Shadows,
} from '@/theme/tokens'
import {
  Card,
  EmptyState,
  ErrorState,
  GlassCard,
  PrimaryButton,
  SecondaryButton,
  Pill,
  BottomSheet,
  AnimatedNumber,
  Avatar,
  Skeleton,
} from '@/components/ui'
import { useRiderSession } from '@/context/RiderSession'
import { riderRequest } from '@/lib/riderApi'
import {
  enqueueOfflineExpense,
  flushOfflineExpenseQueue,
  getExpenseQueue,
  submitExpenseToApi,
} from '@/lib/expenseQueue'
import { triggerHaptic } from '@/lib/haptics'
import { useExpenses } from '@/lib/data'
import { useAppStore } from '@/store/useAppStore'
import { uid } from '@/lib/format'

interface MemberBalance {
  id: string
  name: string
  initials: string
  amount: number
  type: 'owes_you' | 'you_owe' | 'settled'
  forRide: string
}

const INITIAL_BALANCES: MemberBalance[] = [
  {
    id: 'b1',
    name: 'Kabir Mehta',
    initials: 'KM',
    amount: 450,
    type: 'owes_you',
    forRide: 'Haveli Highway Breakfast',
  },
  {
    id: 'b2',
    name: 'Simran Kaur',
    initials: 'SK',
    amount: 220,
    type: 'you_owe',
    forRide: 'Ridge Chai & Tolls',
  },
  {
    id: 'b3',
    name: 'Harleen Sethi',
    initials: 'HS',
    amount: 539,
    type: 'owes_you',
    forRide: 'HP Petrol Pump, Karnal',
  },
  {
    id: 'b4',
    name: 'Devansh Chauhan',
    initials: 'DC',
    amount: 200,
    type: 'owes_you',
    forRide: 'Dharampur Parking',
  },
]

export default function SplitsScreen() {
  return demoMode ? (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <Text style={{ color: Colors.blue, padding: Spacing.md }}>
        DEMO · sample data and simulated actions
      </Text>
      <DemoScreen />
    </View>
  ) : (
    <LiveExpensesScreen />
  )
}

type CategoryType = 'Fuel' | 'Food' | 'Toll' | 'Stay' | 'Repairs' | 'Other'
const CATEGORIES: CategoryType[] = ['Fuel', 'Food', 'Toll', 'Stay', 'Repairs', 'Other']

interface ExpenseItem {
  id: string
  title: string
  amount: number
  currency: string
  perRiderShare: number
  splitCount: number
  category: CategoryType
  settled: boolean
  paidById: string
  payerName: string
  payerAvatarUrl: string | null
  createdAt: string
}

interface SettlementItem {
  id: string
  expenseId: string
  fromId: string
  fromName: string
  fromAvatarUrl: string | null
  toId: string
  toName: string
  toAvatarUrl: string | null
  amount: number
  currency: string
  settled: boolean
}

function currencyPrefix(currency: string) {
  return currency === 'USD' ? '$' : 'Rs '
}

function dayGroupLabel(iso: string) {
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return 'Recent'
  const d = new Date(ts)
  const today = new Date()
  if (d.toDateString() === today.toDateString()) return 'Today'
  const yesterday = new Date(Date.now() - 86400000)
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

function LiveExpensesScreen() {
  const { session, ready } = useRiderSession()
  const router = useRouter()
  const params = useLocalSearchParams<{ rideId?: string }>()
  const queryClient = useQueryClient()

  const targetRideId = params.rideId || 'active'

  const [tab, setTab] = useState<'balances' | 'expenses'>('balances')
  const [settledIds, setSettledIds] = useState<string[]>([])
  const [addOpen, setAddOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [amountText, setAmountText] = useState('')
  const [category, setCategory] = useState<CategoryType>('Fuel')
  const [paidByUserId, setPaidByUserId] = useState(session?.user.id || '')
  const [splitMode, setSplitMode] = useState<'equal' | 'custom'>('equal')
  const [selectedRiderIds, setSelectedRiderIds] = useState<string[]>([])
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({})
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [receiptUri, setReceiptUri] = useState<string | null>(null)
  const [receiptMime, setReceiptMime] = useState<string | null>(null)
  const [queuedCount, setQueuedCount] = useState(0)
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getExpenseQueue().then((q) => setQueuedCount(q.length)).catch(() => {})
  }, [])

  const balancesQuery = useQuery({
    queryKey: ['balances', session?.user.id, targetRideId],
    enabled: Boolean(ready && session),
    queryFn: () =>
      riderRequest<{
        rideId: string | null
        rideTitle: string | null
        currency: string
        youOwe: number
        youAreOwed: number
        settlements: SettlementItem[]
      }>(`rides/${targetRideId}/balances`),
  })

  const expensesQuery = useQuery({
    queryKey: ['expenses', session?.user.id, targetRideId],
    enabled: Boolean(ready && session),
    queryFn: () =>
      riderRequest<{
        rideId: string | null
        rideTitle: string | null
        currency: string
        expenses: ExpenseItem[]
        participants?: { id: string; name: string; avatarUrl: string | null }[]
      }>(`rides/${targetRideId}/expenses`),
  })

  useEffect(() => {
    const participants = expensesQuery.data?.participants ?? []
    if (participants.length > 0 && selectedRiderIds.length === 0) {
      setSelectedRiderIds(participants.map((p) => p.id))
    }
    if (!paidByUserId && session?.user.id) {
      setPaidByUserId(session.user.id)
    }
  }, [expensesQuery.data?.participants, paidByUserId, selectedRiderIds.length, session?.user.id])

  const groupedExpenses = useMemo(() => {
    const list = expensesQuery.data?.expenses ?? []
    const groups = new Map<string, ExpenseItem[]>()
    for (const item of list) {
      const label = dayGroupLabel(item.createdAt)
      if (!groups.has(label)) groups.set(label, [])
      groups.get(label)!.push(item)
    }
    return Array.from(groups.entries())
  }, [expensesQuery.data])

  if (!ready) {
    return (
      <SafeAreaView style={liveStyles.screen}>
        <View style={liveStyles.shell}>
          <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2} borderRadius={Radii.card} />
          <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2} borderRadius={Radii.card} />
        </View>
      </SafeAreaView>
    )
  }

  if (!session) return <Redirect href={'/auth' as Href} />

  const myId = session.user.id
  const activeRideId = balancesQuery.data?.rideId ?? expensesQuery.data?.rideId ?? null
  const currency = balancesQuery.data?.currency || expensesQuery.data?.currency || 'INR'
  const prefix = currencyPrefix(currency)
  const settlements = balancesQuery.data?.settlements ?? []
  const isLoading =
    (balancesQuery.isPending && !balancesQuery.data) ||
    (expensesQuery.isPending && !expensesQuery.data)
  const hasError =
    (balancesQuery.isError && !balancesQuery.data) ||
    (expensesQuery.isError && !expensesQuery.data)

  const handleSettle = async (item: SettlementItem) => {
    if (!item.expenseId) {
      setSettledIds((prev) => [...prev, item.id])
      return
    }
    setBusy(true)
    try {
      await riderRequest(`expenses/${item.expenseId}/settle`, {
        debtorId: item.fromId,
      })
      triggerHaptic('success')
      setSettledIds((prev) => [...prev, item.id])
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['balances'] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['home'] }),
      ])
    } catch {
      triggerHaptic('warning')
    } finally {
      setBusy(false)
    }
  }

  const participantsList = useMemo(() => {
    const list = expensesQuery.data?.participants ?? []
    if (list.length > 0) return list
    return [{ id: myId, name: session.user.name || 'You', avatarUrl: null }]
  }, [expensesQuery.data?.participants, myId, session.user.name])

  const totalAmountNum = Number(amountText) || 0
  const customSplitSum = useMemo(
    () =>
      selectedRiderIds.reduce(
        (acc, id) => acc + (Number(customAmounts[id]) || 0),
        0,
      ),
    [customAmounts, selectedRiderIds],
  )
  const customMismatch =
    splitMode === 'custom' &&
    totalAmountNum > 0 &&
    Math.abs(customSplitSum - totalAmountNum) > 0.05

  const handlePickReceipt = async (source: 'camera' | 'gallery') => {
    try {
      const ImagePicker = await import('expo-image-picker')
      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ quality: 0.7, mediaTypes: ['images'] })
          : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] })
      if (!res.canceled && res.assets[0]) {
        setReceiptUri(res.assets[0].uri)
        setReceiptMime(res.assets[0].mimeType || 'image/jpeg')
        triggerHaptic('selection')
      }
    } catch {
      setFormError('Camera or gallery unavailable on this device.')
    }
  }

  const handleFlushQueue = async () => {
    setBusy(true)
    try {
      const { flushed, remaining } = await flushOfflineExpenseQueue()
      setQueuedCount(remaining.length)
      if (flushed > 0) {
        triggerHaptic('success')
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['balances'] }),
          queryClient.invalidateQueries({ queryKey: ['expenses'] }),
          queryClient.invalidateQueries({ queryKey: ['home'] }),
        ])
      }
    } finally {
      setBusy(false)
    }
  }

  const handleCreateExpense = async () => {
    if (!activeRideId) return
    const num = Number(amountText)
    if (!Number.isFinite(num) || num <= 0) {
      setFormError('Enter a valid amount.')
      return
    }
    if (title.trim().length < 2) {
      setFormError('Enter an expense description.')
      return
    }
    const splitIds = selectedRiderIds.length ? selectedRiderIds : [myId]
    if (splitMode === 'custom' && Math.abs(customSplitSum - num) > 0.05) {
      setFormError(`Custom splits (${prefix}${customSplitSum.toFixed(0)}) must equal ${prefix}${num.toFixed(0)}.`)
      return
    }
    const splits =
      splitMode === 'custom'
        ? splitIds.map((uid) => ({ userId: uid, amount: Number(customAmounts[uid]) || 0 }))
        : splitIds.map((uid) => ({
            userId: uid,
            amount: Math.round((num / splitIds.length) * 100) / 100,
          }))

    const payload = {
      rideId: activeRideId,
      title: title.trim(),
      amount: num,
      currency,
      category,
      paidByUserId: paidByUserId || myId,
      splitMode,
      splits,
      date: expenseDate,
      receiptUri,
      receiptMime,
    }

    setFormError('')
    setBusy(true)
    try {
      await submitExpenseToApi(payload)
      triggerHaptic('success')
      setTitle('')
      setAmountText('')
      setReceiptUri(null)
      setAddOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['balances'] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
        queryClient.invalidateQueries({ queryKey: ['home'] }),
      ])
    } catch {
      const next = await enqueueOfflineExpense(payload)
      setQueuedCount(next.length)
      triggerHaptic('warning')
      setTitle('')
      setAmountText('')
      setReceiptUri(null)
      setAddOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <SafeAreaView edges={['top', 'right', 'left']} style={liveStyles.screen}>
      <ScrollView
        contentContainerStyle={liveStyles.shell}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={balancesQuery.isRefetching || expensesQuery.isRefetching}
            onRefresh={() => {
              void balancesQuery.refetch()
              void expensesQuery.refetch()
            }}
            tintColor={Colors.blue}
            colors={[Colors.blue]}
          />
        }
      >
        <View style={liveStyles.headerRow}>
          <Text style={liveStyles.pageTitle}>Expenses</Text>
          {queuedCount > 0 ? (
            <Pressable onPress={() => void handleFlushQueue()}>
              <Pill label={`Retry queued (${queuedCount})`} tone="violet" size="sm" />
            </Pressable>
          ) : !!balancesQuery.data?.rideTitle ? (
            <Text style={liveStyles.captionText} numberOfLines={1}>
              {balancesQuery.data.rideTitle}
            </Text>
          ) : null}
        </View>

        {isLoading ? (
          <View style={liveStyles.stack}>
            <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2} borderRadius={Radii.card} />
            <Skeleton width="100%" height={TouchTargets.minTouch} borderRadius={Radii.sm} />
            <Skeleton width="100%" height={TouchTargets.primaryButtonHeight * 2} borderRadius={Radii.card} />
          </View>
        ) : hasError ? (
          <ErrorState
            title="Couldn’t load expenses"
            message={
              balancesQuery.error instanceof Error
                ? balancesQuery.error.message
                : 'Check connection and try again.'
            }
            onRetry={() => {
              void balancesQuery.refetch()
              void expensesQuery.refetch()
            }}
          />
        ) : !activeRideId ? (
          <EmptyState
            icon={<Receipt size={Spacing.xl} color={Colors.blue} />}
            title="No shared expenses yet"
            description="Join or plan a ride first to split fuel, food, and tolls with your pack."
            actionLabel="Explore rides"
            onAction={() => router.push('/rides' as Href)}
          />
        ) : (
          <View style={liveStyles.stack}>
            {/* Top Summary Card */}
            <Card variant="elevated">
              <View style={liveStyles.summaryRow}>
                <View style={liveStyles.summaryCol}>
                  <View style={liveStyles.summaryLabelRow}>
                    <ArrowUpRight size={Spacing.md} color={Colors.violet} />
                    <Text style={liveStyles.captionText}>YOU OWE</Text>
                  </View>
                  <Text style={liveStyles.oweValue}>
                    {prefix}
                    {(balancesQuery.data?.youOwe ?? 0).toFixed(0)}
                  </Text>
                </View>
                <View style={liveStyles.divider} />
                <View style={liveStyles.summaryCol}>
                  <View style={liveStyles.summaryLabelRow}>
                    <ArrowDownLeft size={Spacing.md} color={Colors.green} />
                    <Text style={liveStyles.captionText}>YOU ARE OWED</Text>
                  </View>
                  <Text style={liveStyles.owedValue}>
                    {prefix}
                    {(balancesQuery.data?.youAreOwed ?? 0).toFixed(0)}
                  </Text>
                </View>
              </View>
            </Card>

            {/* Balances | Expenses Segmented Control */}
            <View style={liveStyles.segments} accessibilityRole="tablist">
              {(['balances', 'expenses'] as const).map((key) => {
                const active = tab === key
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    style={[liveStyles.segment, active && liveStyles.segmentActive]}
                    onPress={() => {
                      triggerHaptic('selection')
                      setTab(key)
                    }}
                  >
                    <Text style={[liveStyles.segmentText, active && liveStyles.segmentTextActive]}>
                      {key === 'balances' ? 'Balances' : 'Expenses'}
                    </Text>
                  </Pressable>
                )
              })}
            </View>

            {tab === 'balances' ? (
              settlements.length === 0 ? (
                <GlassCard glow="green">
                  <View style={liveStyles.allSettledRow}>
                    <Pill label="SETTLED" tone="green" size="sm" />
                    <Text style={liveStyles.bodyText}>All ride balances are settled.</Text>
                  </View>
                </GlassCard>
              ) : (
                <View style={liveStyles.stack}>
                  {settlements.map((item) => {
                    const isSettled = item.settled || settledIds.includes(item.id)
                    const isOwedToMe = item.toId === myId
                    const isMeOwing = item.fromId === myId
                    const counterparty = isOwedToMe
                      ? { name: item.fromName, avatarUrl: item.fromAvatarUrl }
                      : { name: item.toName, avatarUrl: item.toAvatarUrl }
                    const statement = isOwedToMe
                      ? `${item.fromName} owes you ${prefix}${item.amount.toFixed(0)}`
                      : isMeOwing
                        ? `You owe ${item.toName} ${prefix}${item.amount.toFixed(0)}`
                        : `${item.fromName} owes ${item.toName} ${prefix}${item.amount.toFixed(0)}`

                    return (
                      <Card
                        key={item.id}
                        variant="elevated"
                      >
                        <View style={liveStyles.settlementRow}>
                          <Avatar
                            name={counterparty.name}
                            uri={counterparty.avatarUrl}
                            size="md"
                          />
                          <View style={liveStyles.flex1}>
                            <View style={liveStyles.settlementDirRow}>
                              <ArrowRight
                                size={Spacing.md}
                                color={isOwedToMe ? Colors.green : Colors.violet}
                              />
                              <Text style={liveStyles.headlineText} numberOfLines={2}>
                                {statement}
                              </Text>
                            </View>
                            <Text style={liveStyles.captionText}>
                              {isSettled ? 'Settled' : 'Pending settlement'}
                            </Text>
                          </View>
                          {isSettled ? (
                            <Pill label="Settled" tone="green" size="sm" />
                          ) : (
                            <SecondaryButton
                              title="Mark settled"
                              disabled={busy}
                              onPress={() => void handleSettle(item)}
                            />
                          )}
                        </View>
                      </Card>
                    )
                  })}
                </View>
              )
            ) : groupedExpenses.length === 0 ? (
              <EmptyState
                icon={<Receipt size={Spacing.xl} color={Colors.lime} />}
                title="No expenses yet"
                description="Tap Add expense below to log fuel, food, or tolls."
              />
            ) : (
              <View style={liveStyles.stack}>
                {groupedExpenses.map(([day, items]) => (
                  <View key={day} style={liveStyles.dayGroup}>
                    <Text style={liveStyles.dayHeader}>{day}</Text>
                    {items.map((exp) => (
                      <Card key={exp.id} variant="flat">
                        <View style={liveStyles.expenseRow}>
                          <Avatar
                            name={exp.payerName}
                            uri={exp.payerAvatarUrl}
                            size="sm"
                          />
                          <View style={liveStyles.flex1}>
                            <View style={liveStyles.expenseTop}>
                              <Text style={liveStyles.headlineText} numberOfLines={1}>
                                {exp.title}
                              </Text>
                              <Pill label={exp.category} tone="blue" size="sm" />
                            </View>
                            <Text style={liveStyles.captionText} numberOfLines={1}>
                              Paid by {exp.payerName} · {prefix}
                              {exp.perRiderShare.toFixed(0)}/rider
                            </Text>
                          </View>
                          <Text style={liveStyles.amountTag}>
                            {prefix}
                            {exp.amount.toFixed(0)}
                          </Text>
                        </View>
                      </Card>
                    ))}
                  </View>
                ))}
              </View>
            )}

            {/* Single Primary CTA */}
            <PrimaryButton
              title="Add expense"
              onPress={() => {
                triggerHaptic('light')
                setFormError('')
                setAddOpen(true)
              }}
            />
          </View>
        )}
      </ScrollView>

      {/* Screen 8: Add Expense Sheet */}
      <BottomSheet visible={addOpen} onClose={() => setAddOpen(false)}>
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={liveStyles.sheetStack}>
            <Text style={liveStyles.cardTitle}>Add expense</Text>
            <TextInput
              accessibilityLabel="Amount"
              value={amountText}
              onChangeText={(v) => {
                setAmountText(v)
                setFormError('')
              }}
              keyboardType="decimal-pad"
              placeholder={`${prefix}0`}
              placeholderTextColor={Colors.textMuted}
              style={liveStyles.amountInput}
            />
            <TextInput
              accessibilityLabel="Expense title"
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Shell Fuel Stop"
              placeholderTextColor={Colors.textMuted}
              style={liveStyles.input}
            />
            <Text style={liveStyles.captionText}>Category</Text>
            <View style={liveStyles.categoryGrid}>
              {CATEGORIES.map((cat) => {
                const iconColor = category === cat ? Colors.lime : Colors.textSecondary
                const CatIcon =
                  cat === 'Fuel'
                    ? Fuel
                    : cat === 'Food'
                      ? Coffee
                      : cat === 'Toll'
                        ? Car
                        : cat === 'Repairs'
                          ? Wrench
                          : Receipt
                return (
                  <Pressable
                    key={cat}
                    onPress={() => {
                      triggerHaptic('selection')
                      setCategory(cat)
                    }}
                    style={[
                      liveStyles.catChip,
                      category === cat && liveStyles.catChipActive,
                    ]}
                  >
                    <CatIcon size={Spacing.md} color={iconColor} />
                    <Text
                      style={[
                        liveStyles.captionText,
                        category === cat && liveStyles.catChipTextActive,
                      ]}
                    >
                      {cat}
                    </Text>
                  </Pressable>
                )
              })}
            </View>

            <Text style={liveStyles.captionText}>Paid by</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={liveStyles.categoryGrid}>
                {participantsList.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => setPaidByUserId(p.id)}
                    style={[
                      liveStyles.catChip,
                      paidByUserId === p.id && liveStyles.catChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        liveStyles.captionText,
                        paidByUserId === p.id && liveStyles.catChipTextActive,
                      ]}
                    >
                      {p.id === myId ? 'You' : p.name.split(' ')[0]}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>

            <View style={liveStyles.headerRow}>
              <Text style={liveStyles.captionText}>Split between</Text>
              <View style={liveStyles.splitToggle}>
                {(['equal', 'custom'] as const).map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => setSplitMode(m)}
                    style={[liveStyles.splitBtn, splitMode === m && liveStyles.splitBtnActive]}
                  >
                    <Text style={[liveStyles.captionText, splitMode === m && liveStyles.catChipTextActive]}>
                      {m === 'equal' ? 'Equal' : 'Custom'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={liveStyles.categoryGrid}>
              {participantsList.map((p) => {
                const selected = selectedRiderIds.includes(p.id)
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      setSelectedRiderIds((prev) =>
                        prev.includes(p.id)
                          ? prev.length > 1
                            ? prev.filter((x) => x !== p.id)
                            : prev
                          : [...prev, p.id],
                      )
                    }}
                    style={[liveStyles.catChip, selected && liveStyles.catChipActive]}
                  >
                    <Text style={[liveStyles.captionText, selected && liveStyles.catChipTextActive]}>
                      {p.id === myId ? 'You' : p.name.split(' ')[0]}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
            {splitMode === 'custom' && (
              <View style={liveStyles.stack}>
                {selectedRiderIds.map((rid) => {
                  const rider = participantsList.find((p) => p.id === rid)
                  return (
                    <View key={rid} style={liveStyles.headerRow}>
                      <Text style={liveStyles.bodyText}>{rider?.name || 'Rider'}</Text>
                      <TextInput
                        keyboardType="decimal-pad"
                        value={customAmounts[rid] || ''}
                        onChangeText={(val) =>
                          setCustomAmounts((prev) => ({ ...prev, [rid]: val }))
                        }
                        placeholder="0"
                        placeholderTextColor={Colors.textMuted}
                        style={liveStyles.customAmtInput}
                      />
                    </View>
                  )
                })}
                {customMismatch && (
                  <Text style={liveStyles.errorText}>
                    Split total ({prefix}{customSplitSum.toFixed(0)}) must equal {prefix}{totalAmountNum.toFixed(0)}
                  </Text>
                )}
              </View>
            )}

            <TextInput
              accessibilityLabel="Date"
              value={expenseDate}
              onChangeText={setExpenseDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={Colors.textMuted}
              style={liveStyles.input}
            />

            <View style={liveStyles.headerRow}>
              <SecondaryButton
                title="Camera"
                icon={<Camera size={Spacing.lg} color={Colors.text} />}
                onPress={() => void handlePickReceipt('camera')}
                style={liveStyles.flex1}
              />
              <SecondaryButton
                title="Gallery"
                icon={<ImageIcon size={Spacing.lg} color={Colors.blue} />}
                onPress={() => void handlePickReceipt('gallery')}
                style={liveStyles.flex1}
              />
            </View>
            {!!receiptUri && (
              <View style={liveStyles.receiptPreview}>
                <Image source={{ uri: receiptUri }} style={liveStyles.receiptImg} />
                <SecondaryButton
                  title="Remove"
                  variant="danger"
                  onPress={() => setReceiptUri(null)}
                />
              </View>
            )}

            {!!formError && <Text style={liveStyles.errorText}>{formError}</Text>}
            <PrimaryButton
              title="Save expense"
              loading={busy}
              onPress={() => void handleCreateExpense()}
            />
          </View>
        </ScrollView>
      </BottomSheet>
    </SafeAreaView>
  )
}

const liveStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  shell: {
    flexGrow: 1,
    width: '100%',
    maxWidth: Intro.pageMax,
    alignSelf: 'center',
    padding: Spacing.lg,
    paddingBottom: TouchTargets.tabBarHeight + Spacing.xxxl,
    gap: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  pageTitle: { ...TypeScale.title, color: Colors.text },
  stack: { gap: Spacing.md },
  sheetStack: { gap: Spacing.md, paddingBottom: Spacing.xl },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  summaryLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xxs,
  },
  divider: {
    width: Intro.line,
    height: TouchTargets.minTouch,
    backgroundColor: Colors.border,
  },
  oweValue: {
    ...TypeScale.metricTabular,
    fontSize: 28,
    lineHeight: 34,
    color: Colors.violet,
  },
  owedValue: {
    ...TypeScale.metricTabular,
    fontSize: 28,
    lineHeight: 34,
    color: Colors.green,
  },
  segments: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: Radii.sm,
    padding: Spacing.xs,
    borderWidth: Intro.line,
    borderColor: Colors.border,
  },
  segment: {
    flex: 1,
    minHeight: TouchTargets.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radii.badge,
  },
  segmentActive: { backgroundColor: Colors.cardHover },
  segmentText: { ...Typography.headline, color: Colors.textSecondary },
  segmentTextActive: { color: Colors.lime },
  allSettledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  settlementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  settlementDirRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  dayGroup: { gap: Spacing.sm },
  dayHeader: { ...TypeScale.label, color: Colors.textMuted },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  expenseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  flex1: { flex: 1, minWidth: 0, gap: Spacing.xxs },
  cardTitle: { ...TypeScale.headline, color: Colors.text },
  headlineText: { ...TypeScale.headline, color: Colors.text, flexShrink: 1 },
  bodyText: { ...TypeScale.body, color: Colors.textSecondary },
  captionText: { ...TypeScale.caption, color: Colors.textMuted },
  errorText: { ...TypeScale.caption, color: Colors.violet },
  amountTag: { ...TypeScale.metricTabular, color: Colors.text },
  input: {
    ...Typography.body,
    color: Colors.text,
    backgroundColor: Colors.surface,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
    minHeight: TouchTargets.minTouch,
    minWidth: 0,
    paddingHorizontal: Spacing.md,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  catChip: {
    flexDirection: 'row',
    gap: Spacing.xs,
    minHeight: TouchTargets.minTouch - Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surface,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catChipActive: {
    borderColor: Colors.lime,
    backgroundColor: Colors.cardHover,
  },
  catChipTextActive: { color: Colors.lime },
  amountInput: {
    ...Typography.telemetryMonoLarge,
    color: Colors.lime,
    backgroundColor: Colors.surface,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    minHeight: TouchTargets.primaryButtonHeight,
    paddingHorizontal: Spacing.md,
    textAlign: 'center',
  },
  splitToggle: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: Radii.sm,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    padding: Spacing.xxs,
  },
  splitBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.badge,
  },
  splitBtnActive: { backgroundColor: Colors.cardHover },
  customAmtInput: {
    ...Typography.telemetryMono,
    color: Colors.text,
    backgroundColor: Colors.surface,
    borderWidth: Intro.line,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
    minHeight: TouchTargets.minTouch - Spacing.xs,
    minWidth: TouchTargets.primaryButtonHeight + Spacing.lg,
    paddingHorizontal: Spacing.sm,
    textAlign: 'right',
  },
  receiptPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  receiptImg: {
    width: TouchTargets.primaryButtonHeight,
    height: TouchTargets.primaryButtonHeight,
    borderRadius: Radii.sm,
  },
})
function DemoScreen() {
  const { data: expenses } = useExpenses()
  const params = useLocalSearchParams<{ sheet?: string }>()
  const pushToast = useAppStore((state) => state.pushToast)
  const addExpense = useAppStore((state) => state.addExpense)

  const [balances, setBalances] = useState<MemberBalance[]>(INITIAL_BALANCES)
  const [addSheetOpen, setAddSheetOpen] = useState(params.sheet === 'add')

  // New expense form state
  const [expenseAmount, setExpenseAmount] = useState('2400')
  const [expenseTitle, setExpenseTitle] = useState('Highway Dhaba Stop')
  const [selectedCategory, setSelectedCategory] = useState<'fuel' | 'food' | 'toll' | 'spares'>('food')

  // Calculate net balance
  const netPackOwes = balances.reduce((acc, curr) => {
    if (curr.type === 'owes_you') return acc + curr.amount
    if (curr.type === 'you_owe') return acc - curr.amount
    return acc
  }, 0)

  const handleSettle = (id: string, name: string) => {
    triggerHaptic('success')
    setBalances((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, type: 'settled', amount: 0 } : item
      )
    )
    pushToast('Settlement Recorded', `All debts with ${name} are settled`, 'success')
  }

  const handleCreateExpense = () => {
    const parsedAmount = parseInt(expenseAmount, 10) || 0
    if (parsedAmount <= 0) return

    triggerHaptic('success')
    addExpense({
      id: uid('exp'),
      rideId: 'r_sunrise',
      paidByUserId: 'u_arjun',
      title: expenseTitle,
      amount: parsedAmount,
      currency: 'INR',
      perRiderShare: Math.round(parsedAmount / 4),
      splitCount: 4,
      lineItems: [{ label: expenseTitle, qty: 1, price: parsedAmount }],
      createdAt: new Date().toISOString(),
    })

    // Update balances
    setBalances((prev) => [
      {
        id: uid('bal'),
        name: 'Kabir Mehta',
        initials: 'KM',
        amount: Math.round(parsedAmount / 4),
        type: 'owes_you',
        forRide: expenseTitle,
      },
      ...prev,
    ])

    setAddSheetOpen(false)
    pushToast('Expense Split with Pack', `₹${parsedAmount} split among 4 riders`, 'success')
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>PACK SPLITS</Text>
          <Pill
            label="UPI AUTOPAY ACTIVE"
            tone="green"
            size="sm"
            icon={<CheckCircle2 size={10} color={Colors.green} />}
          />
        </View>

        {/* 1. Big Summary Card */}
        <GlassCard glow="blue" style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>NET PACK BALANCE</Text>
          <View style={styles.summaryAmountRow}>
            <Text style={styles.currencySymbol}>₹</Text>
            <AnimatedNumber
              value={Math.abs(netPackOwes)}
              style={styles.bigAmount}
            />
          </View>
          <Text style={styles.summarySubtext}>
            {netPackOwes >= 0 ? 'Pack owes you ₹' + netPackOwes : 'You owe ₹' + Math.abs(netPackOwes)}
          </Text>

          <View style={styles.summaryFooterRow}>
            <View style={styles.summaryBadge}>
              <Text style={styles.summaryBadgeLabel}>ACTIVE SPLITS</Text>
              <Text style={styles.summaryBadgeVal}>3 Rides</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryBadge}>
              <Text style={styles.summaryBadgeLabel}>TOTAL SPENT</Text>
              <Text style={styles.summaryBadgeVal}>₹7,890</Text>
            </View>
          </View>
        </GlassCard>

        {/* 2. Per-Person Owed Breakdown List */}
        <View style={styles.breakdownHeaderRow}>
          <Text style={styles.sectionTitle}>MEMBER BALANCES</Text>
          <Text style={styles.sectionSubtitle}>Tap Settle to clear via UPI</Text>
        </View>

        <View style={styles.balancesList}>
          {balances.map((item) => {
            const isSettled = item.type === 'settled'
            const isOwed = item.type === 'owes_you'

            return (
              <GlassCard key={item.id} style={styles.balanceCard}>
                <View style={styles.balanceLeft}>
                  <Avatar
                    name={item.name}
                    size={36}
                  />
                  <View style={styles.balanceInfo}>
                    <Text style={styles.balanceName}>{item.name}</Text>
                    <Text style={styles.balanceRide} numberOfLines={1}>
                      {item.forRide}
                    </Text>
                  </View>
                </View>

                <View style={styles.balanceRight}>
                  {isSettled ? (
                    <View style={styles.settledBadge}>
                      <Check size={12} color={Colors.green} />
                      <Text style={styles.settledText}>SETTLED</Text>
                    </View>
                  ) : (
                    <>
                      <Text
                        style={[
                          styles.balanceAmount,
                          isOwed ? styles.amountGreen : styles.amountRed,
                        ]}
                      >
                        {isOwed ? `+₹${item.amount}` : `-₹${item.amount}`}
                      </Text>
                      <Pressable
                        style={styles.settleButton}
                        onPress={() => handleSettle(item.id, item.name)}
                        accessibilityRole="button"
                        accessibilityLabel={`Settle balance with ${item.name}`}
                      >
                        <Text style={styles.settleButtonText}>Settle</Text>
                      </Pressable>
                    </>
                  )}
                </View>
              </GlassCard>
            )
          })}
        </View>

        {/* Bottom spacer for floating action & tab bar */}
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* Floating "+ Add Expense" Button (56px) */}
      <View style={styles.floatingActionWrapper}>
        <PrimaryButton
          title="Add Expense"
          icon={<Plus size={18} color="#000000" />}
          onPress={() => {
            triggerHaptic('light')
            setAddSheetOpen(true)
          }}
          style={styles.addExpenseButton}
        />
      </View>

      {/* Quick Add Expense BottomSheet */}
      <BottomSheet
        visible={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        maxHeight={520}
      >
        <View style={styles.sheetHeader}>
          <View>
            <Text style={styles.sheetTitle}>Split New Expense</Text>
            <Text style={styles.sheetSubtitle}>Divided equally across 4 riders</Text>
          </View>
          <Pressable
            onPress={() => setAddSheetOpen(false)}
            style={styles.sheetCloseButton}
          >
            <X size={18} color={Colors.textSecondary} />
          </Pressable>
        </View>

        {/* Amount Input */}
        <View style={styles.amountInputContainer}>
          <Text style={styles.inputPrefix}>₹</Text>
          <TextInput
            style={styles.amountInput}
            value={expenseAmount}
            onChangeText={setExpenseAmount}
            keyboardType="numeric"
            placeholder="0"
            placeholderTextColor={Colors.textMuted}
          />
        </View>

        {/* Preset Chips */}
        <View style={styles.presetChipsRow}>
          {['500', '1200', '2400', '4800'].map((val) => (
            <Pressable
              key={val}
              style={[
                styles.presetChip,
                expenseAmount === val && styles.presetChipActive,
              ]}
              onPress={() => {
                triggerHaptic('selection')
                setExpenseAmount(val)
              }}
            >
              <Text
                style={[
                  styles.presetChipText,
                  expenseAmount === val && styles.presetChipTextActive,
                ]}
              >
                ₹{val}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Category Picker */}
        <Text style={styles.fieldLabel}>CATEGORY</Text>
        <View style={styles.categoryRow}>
          {[
            { id: 'food', label: 'Dhaba / Food', Icon: Coffee },
            { id: 'fuel', label: 'Petrol', Icon: Fuel },
            { id: 'toll', label: 'Tolls', Icon: Car },
            { id: 'spares', label: 'Spares', Icon: Wrench },
          ].map(({ id, label, Icon }) => {
            const isSel = selectedCategory === id
            return (
              <Pressable
                key={id}
                style={[styles.categoryCard, isSel && styles.categoryCardActive]}
                onPress={() => {
                  triggerHaptic('selection')
                  setSelectedCategory(id as any)
                  setExpenseTitle(label)
                }}
              >
                <Icon
                  size={16}
                  color={isSel ? Colors.blue : Colors.textMuted}
                />
                <Text
                  style={[
                    styles.categoryText,
                    isSel && styles.categoryTextActive,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            )
          })}
        </View>

        {/* Submit Button */}
        <PrimaryButton
          title="Split with Pack"
          onPress={handleCreateExpense}
          style={styles.sheetSubmitButton}
        />
      </BottomSheet>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background, // Pure #000000
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: 120,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
    marginBottom: Spacing.md,
  },
  headerTitle: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 16,
    color: Colors.text,
    letterSpacing: -0.4,
  },
  summaryCard: {
    padding: Spacing.lg,
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  summaryLabel: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 10,
    color: Colors.textMuted,
    letterSpacing: 0.8,
  },
  summaryAmountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginVertical: Spacing.xs,
  },
  currencySymbol: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 28,
    color: Colors.blue,
    marginRight: 2,
  },
  bigAmount: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 34,
    color: Colors.text,
  },
  summarySubtext: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: Colors.textSecondary,
  },
  summaryFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    width: '100%',
    gap: Spacing.xl,
  },
  summaryBadge: {
    alignItems: 'center',
  },
  summaryBadgeLabel: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 9,
    color: Colors.textMuted,
  },
  summaryBadgeVal: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 12,
    color: Colors.text,
    marginTop: 1,
  },
  summaryDivider: {
    width: 1,
    height: 20,
    backgroundColor: Colors.border,
  },
  breakdownHeaderRow: {
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 12,
    color: Colors.textSecondary,
    letterSpacing: 0.8,
  },
  sectionSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
  },
  balancesList: {
    gap: Spacing.sm,
  },
  balanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
  },
  balanceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  balanceInfo: {
    flex: 1,
  },
  balanceName: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: Colors.text,
  },
  balanceRide: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  balanceRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  balanceAmount: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 13,
  },
  amountGreen: {
    color: Colors.green,
  },
  amountRed: {
    color: Colors.red,
  },
  settleButton: {
    backgroundColor: 'rgba(16, 177, 251, 0.12)',
    borderWidth: 1,
    borderColor: Colors.blueBorder,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  settleButtonText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 10,
    color: Colors.blue,
  },
  settledBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  settledText: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 9,
    color: Colors.green,
  },
  bottomSpacer: {
    height: 160,
  },
  floatingActionWrapper: {
    position: 'absolute',
    bottom: 96,
    left: Spacing.lg,
    right: Spacing.lg,
    zIndex: 50,
  },
  addExpenseButton: {
    width: '100%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  sheetTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: Colors.text,
  },
  sheetSubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  sheetCloseButton: {
    padding: Spacing.xs,
  },
  amountInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: Radii.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
  },
  inputPrefix: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 28,
    color: Colors.blue,
    marginRight: 4,
  },
  amountInput: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 28,
    color: Colors.text,
    minWidth: 120,
    textAlign: 'left',
  },
  presetChipsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
    gap: Spacing.xs,
  },
  presetChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
  },
  presetChipActive: {
    borderColor: Colors.blueBorder,
    backgroundColor: 'rgba(16, 177, 251, 0.1)',
  },
  presetChipText: {
    fontFamily: 'SpaceGrotesk_600SemiBold',
    fontSize: 12,
    color: Colors.textSecondary,
  },
  presetChipTextActive: {
    color: Colors.blue,
  },
  fieldLabel: {
    fontFamily: 'SpaceGrotesk_700Bold',
    fontSize: 10,
    color: Colors.textMuted,
    letterSpacing: 0.8,
    marginBottom: Spacing.xs,
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.sm,
    flexBasis: '47%',
  },
  categoryCardActive: {
    borderColor: Colors.blueBorder,
    backgroundColor: 'rgba(16, 177, 251, 0.1)',
  },
  categoryText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    color: Colors.textSecondary,
  },
  categoryTextActive: {
    color: Colors.text,
  },
  sheetSubmitButton: {
    width: '100%',
  },
})
