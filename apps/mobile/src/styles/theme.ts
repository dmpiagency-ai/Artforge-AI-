import { StyleSheet } from "react-native";
import { STUDIO_TOKENS } from "@artforge/shared";

export const mobileStyles = StyleSheet.create({
  safeRoot: {
    flex: 1,
    backgroundColor: STUDIO_TOKENS.colors.bgCanvas
  },
  ambientGlowTop: {
    position: "absolute",
    top: -60,
    right: -50,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: "rgba(124, 58, 237, 0.14)"
  },
  header: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  logoTriangleWrap: {
    width: 28,
    height: 26,
    alignItems: "center",
    justifyContent: "center"
  },
  logoApex: {
    width: 9,
    height: 9,
    backgroundColor: STUDIO_TOKENS.colors.accentLime,
    borderRadius: 2,
    transform: [{ rotate: "45deg" }],
    marginBottom: 3
  },
  logoLegsRow: {
    flexDirection: "row",
    gap: 6
  },
  logoLegLeft: {
    width: 8,
    height: 11,
    backgroundColor: STUDIO_TOKENS.colors.accentLime,
    borderRadius: 2,
    transform: [{ skewX: "-20deg" }]
  },
  logoLegRight: {
    width: 8,
    height: 11,
    backgroundColor: STUDIO_TOKENS.colors.accentLime,
    borderRadius: 2,
    transform: [{ skewX: "20deg" }]
  },
  brandTitle: {
    color: STUDIO_TOKENS.colors.inkPrimary,
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.6
  },
  headerRightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  healthDotBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: STUDIO_TOKENS.colors.bgElevated,
    borderWidth: 1,
    borderColor: STUDIO_TOKENS.colors.borderSubtle,
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: STUDIO_TOKENS.colors.statusWarn
  },
  statusMiniText: {
    color: STUDIO_TOKENS.colors.inkSecondary,
    fontSize: 11,
    fontWeight: "600"
  },
  avatarBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center"
  },
  avatarImg: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.22)"
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 28,
    gap: 16
  },
  welcomeTitle: {
    color: STUDIO_TOKENS.colors.inkPrimary,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.4
  },
  welcomeSubtitle: {
    color: STUDIO_TOKENS.colors.inkSecondary,
    fontSize: 13.5,
    marginTop: 3
  },
  uploadDashedBox: {
    minHeight: 136,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(255, 255, 255, 0.18)",
    backgroundColor: "#14171E",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden"
  },
  uploadEmptyInner: {
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    gap: 5
  },
  uploadIconFrame: {
    width: 38,
    height: 30,
    borderRadius: 6,
    borderWidth: 1.8,
    borderColor: "#B7C0CE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4
  },
  uploadIconInnerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#B7C0CE",
    alignSelf: "flex-start",
    marginLeft: 5,
    marginBottom: 2
  },
  uploadIconMountain: {
    width: 22,
    height: 7,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    backgroundColor: "rgba(183,192,206,0.45)"
  },
  uploadTitleText: {
    color: STUDIO_TOKENS.colors.inkPrimary,
    fontSize: 14.5,
    fontWeight: "700"
  },
  uploadHintText: {
    color: STUDIO_TOKENS.colors.inkMuted,
    fontSize: 11.5
  },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7
  },
  sparkleMark: {
    color: STUDIO_TOKENS.colors.accentLime,
    fontSize: 15,
    fontWeight: "800"
  },
  sectionHeading: {
    color: STUDIO_TOKENS.colors.inkPrimary,
    fontSize: 15,
    fontWeight: "700"
  },
  directionThumbItem: {
    width: 96,
    marginRight: 11,
    alignItems: "center"
  },
  directionThumbFrame: {
    width: 92,
    height: 92,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: STUDIO_TOKENS.colors.bgCard
  },
  directionThumbFrameActive: {
    borderWidth: 2,
    borderColor: STUDIO_TOKENS.colors.accentLime
  },
  directionThumbImg: {
    width: "100%",
    height: "100%"
  },
  directionThumbLabel: {
    marginTop: 6,
    color: STUDIO_TOKENS.colors.inkSecondary,
    fontSize: 11.5,
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 15
  },
  directionThumbLabelActive: {
    color: STUDIO_TOKENS.colors.inkPrimary,
    fontWeight: "700"
  },
  formStack: {
    gap: 10
  },
  fieldCard: {
    minHeight: 58,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: STUDIO_TOKENS.colors.borderSubtle,
    backgroundColor: "#14171E",
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  fieldBadgeIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.04)",
    alignItems: "center",
    justifyContent: "center"
  },
  fieldBadgeGlyph: {
    color: "#AEB7C6",
    fontSize: 13,
    fontWeight: "700"
  },
  fieldBody: {
    flex: 1
  },
  fieldLabel: {
    color: "#B9C2D0",
    fontSize: 11.5,
    fontWeight: "600"
  },
  fieldTextInput: {
    color: STUDIO_TOKENS.colors.inkPrimary,
    fontSize: 13.5,
    paddingVertical: 2,
    marginTop: 1
  },
  fieldValueText: {
    color: STUDIO_TOKENS.colors.inkPrimary,
    fontSize: 13.5,
    marginTop: 2
  },
  fieldPlaceholderText: {
    color: STUDIO_TOKENS.colors.inkMuted,
    fontSize: 13.5,
    marginTop: 2
  },
  fieldChevron: {
    color: STUDIO_TOKENS.colors.inkMuted,
    fontSize: 14,
    fontWeight: "700"
  },
  limeContinueBtn: {
    minHeight: 52,
    borderRadius: 999,
    backgroundColor: STUDIO_TOKENS.colors.accentLime,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 2
  },
  limeContinueText: {
    color: STUDIO_TOKENS.colors.accentLimeInk,
    fontSize: 15,
    fontWeight: "800"
  },
  card: {
    backgroundColor: "#14171E",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: STUDIO_TOKENS.colors.borderSubtle,
    padding: 16,
    gap: 12
  },
  buttonRow: {
    flexDirection: "row",
    gap: 10
  },
  btnSecondary: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    backgroundColor: STUDIO_TOKENS.colors.bgCard,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12
  },
  btnSecondaryText: {
    color: STUDIO_TOKENS.colors.inkPrimary,
    fontSize: 13,
    fontWeight: "600"
  },
  errorBanner: {
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(248, 113, 113, 0.45)",
    backgroundColor: "rgba(127, 29, 29, 0.28)",
    padding: 12,
    gap: 8
  },
  errorBannerTitle: {
    color: "#FECACA",
    fontSize: 13,
    fontWeight: "700"
  },
  errorBannerBody: {
    color: "#FCA5A5",
    fontSize: 12,
    lineHeight: 17
  },
  okBanner: {
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "rgba(200, 249, 78, 0.45)",
    backgroundColor: "rgba(132, 204, 22, 0.14)",
    padding: 12,
    gap: 4
  },
  bottomTabBar: {
    flexDirection: "row",
    backgroundColor: "#101217",
    borderTopWidth: 1,
    borderTopColor: STUDIO_TOKENS.colors.borderSubtle,
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 8
  },
  tabItem: {
    flex: 1,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    gap: 3
  },
  tabGlyph: {
    fontSize: 17,
    color: STUDIO_TOKENS.colors.inkMuted
  },
  tabGlyphActive: {
    color: STUDIO_TOKENS.colors.accentLime
  },
  tabLabel: {
    color: STUDIO_TOKENS.colors.inkMuted,
    fontSize: 11,
    fontWeight: "600"
  },
  tabLabelActive: {
    color: STUDIO_TOKENS.colors.accentLime,
    fontWeight: "700"
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(5, 7, 10, 0.78)",
    justifyContent: "flex-end"
  },
  sheetContainer: {
    backgroundColor: "#151922",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    padding: 20,
    gap: 10
  },
  sheetTitle: {
    color: STUDIO_TOKENS.colors.inkPrimary,
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 4
  },
  sheetOptionBtn: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: STUDIO_TOKENS.colors.borderSubtle,
    backgroundColor: "#10131A",
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: "center"
  },
  sheetOptionBtnActive: {
    borderColor: STUDIO_TOKENS.colors.accentLime,
    backgroundColor: "rgba(200, 249, 78, 0.08)"
  },
  sheetOptionTitle: {
    color: STUDIO_TOKENS.colors.inkPrimary,
    fontSize: 14,
    fontWeight: "700"
  },
  sheetOptionHint: {
    color: STUDIO_TOKENS.colors.inkSecondary,
    fontSize: 11.5,
    marginTop: 2
  }
});
