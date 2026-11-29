import React, { useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { Redirect } from 'expo-router'
import { Compass, Fuel, Radar, Receipt } from 'lucide-react-native'
import {
  AvatarStack,
  BottomSheet,
  Card,
  DistanceBadge,
  EmptyState,
  ErrorState,
  ListRow,
  Pill,
  PrimaryButton,
  ScreenContainer,
  ScreenHeader,
  SecondaryButton,
  SectionHeader,
  Skeleton,
  StatTile,
} from '@/components/ui'
import { Colors, Radii, Spacing, TypeScale } from '@/theme/tokens'

function ComponentShowcaseFrame({ width }: { width: 360 | 430 }) {
  const [sheetOpen, setSheetOpen] = useState(false)

  return (
    <View style={[styles.frame, { width }]}>
      <Text style={styles.widthTag}>{width}px Preview</Text>

      <ScreenHeader
        title="Component Gallery"
        subtitle="Night-ride instrument tokens"
        rightSlot={<Pill label="DEV" tone="blue" size="sm" />}
      />

      <SectionHeader title="Cards (Opaque Surfaces)" actionLabel="Open Sheet" onAction={() => setSheetOpen(true)} />
      <Card variant="flat">
        <Text style={styles.cardLabel}>Flat Card (Colors.surface)</Text>
      </Card>
      <Card variant="elevated">
        <Text style={styles.cardLabel}>Elevated Card (Colors.card + ambient)</Text>
      </Card>
      <Card variant="glass">
        <Text style={styles.cardLabel}>Hero Gradient Card (Gradients.heroCard)</Text>
      </Card>

      <SectionHeader title="Buttons (Default / Disabled / Loading)" />
      <PrimaryButton title="Primary Lime (56dp)" onPress={() => {}} />
      <PrimaryButton title="Primary Disabled" disabled onPress={() => {}} />
      <PrimaryButton title="Primary Loading" loading onPress={() => {}} />
      <SecondaryButton title="Secondary (48dp)" onPress={() => {}} />
      <SecondaryButton title="Secondary Disabled" disabled onPress={() => {}} />

      <SectionHeader title="Chips, Avatars & Badges" />
      <View style={styles.wrapRow}>
        <Pill label="Live" tone="blue" size="sm" />
        <Pill label="Settled" tone="green" size="sm" />
        <Pill label="Alert" tone="violet" size="sm" />
        <Pill label="SOS" tone="red" size="sm" />
        <DistanceBadge distanceMeters={420} />
      </View>
      <AvatarStack
        users={[
          { name: 'Harpreet' },
          { name: 'Rahul' },
          { name: 'Vikram' },
          { name: 'Aman' },
        ]}
        max={3}
      />

      <SectionHeader title="Stat Tiles & List Row" />
      <View style={styles.rowGap}>
        <StatTile
          label="Live Riders"
          value={8}
          tone="blue"
          icon={<Radar size={18} color={Colors.blue} strokeWidth={2} />}
        />
        <StatTile
          label="You Are Owed"
          value="Rs 950"
          tone="green"
          icon={<Receipt size={18} color={Colors.green} strokeWidth={2} />}
        />
      </View>

      <Card variant="flat" padded={false}>
        <ListRow
          title="Fuel Stop · Hebbal Shell"
          subtitle="Paid by Harpreet · Equal split"
          left={<Fuel size={20} color={Colors.lime} strokeWidth={2} />}
          right={<Pill label="Rs 1,200" tone="neutral" size="sm" />}
          showChevron
          onPress={() => {}}
        />
      </Card>

      <SectionHeader title="States (Skeleton / Empty / Error)" />
      <Skeleton height={56} borderRadius={Radii.card} />
      <EmptyState
        icon={<Compass size={24} color={Colors.lime} strokeWidth={2} />}
        title="No rides yet"
        description="Plan a weekend run or join a pack with an invite code."
        actionLabel="Plan a ride"
        onAction={() => {}}
      />
      <ErrorState
        message="Could not reach MotoSync servers. Check connection."
        onRetry={() => {}}
      />

      <BottomSheet visible={sheetOpen} onClose={() => setSheetOpen(false)}>
        <View style={styles.sheetInner}>
          <Text style={styles.cardLabel}>BottomSheet (expo-blur + fallback)</Text>
          <PrimaryButton title="Close Sheet" onPress={() => setSheetOpen(false)} />
        </View>
      </BottomSheet>
    </View>
  )
}

export default function DevComponentsGallery() {
  if (!__DEV__) {
    return <Redirect href="/" />
  }

  return (
    <ScreenContainer scrollable={false}>
      <ScrollView
        contentContainerStyle={styles.galleryScroll}
        showsVerticalScrollIndicator={false}
      >
        <ComponentShowcaseFrame width={360} />
        <ComponentShowcaseFrame width={430} />
      </ScrollView>
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  galleryScroll: {
    padding: Spacing.md,
    gap: Spacing.xxl,
    alignItems: 'center',
  },
  frame: {
    gap: Spacing.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.cardLarge,
    backgroundColor: Colors.background,
  },
  widthTag: {
    ...TypeScale.label,
    color: Colors.lime,
  },
  cardLabel: {
    ...TypeScale.body,
    color: Colors.text,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    alignItems: 'center',
  },
  rowGap: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  sheetInner: {
    gap: Spacing.md,
    paddingBottom: Spacing.lg,
  },
})
