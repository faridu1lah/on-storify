import "../../scripts/preview-guard.mjs"
const legacyPaths = [
  ["/webshops/nieuw", "/shops/new"],
  ["/webshops/:id", "/shops/:id"],
  ["/webshops/:id/databases", "/shops/:id/databases"],
  ["/webshops/:id/overzicht", "/shops/:id/overview"],
  ["/webshops/:id/domeinen", "/shops/:id/domains"],
  ["/webshops/:id/instellingen", "/shops/:id/settings"],
  ["/webshops/:id/activiteiten", "/shops/:id/activity"],
  ["/webshops/:id/uitnodigingen", "/shops/:id/invitations"],
  ["/webshops/:id/functies", "/shops/:id/features"],
  ["/webshops", "/shops"],
  ["/uitnodigingen", "/invitations"],
  ["/domeinen", "/domains"],
  ["/verificaties", "/verifications"],
  ["/migraties", "/migrations"],
  ["/taken", "/jobs"],
  ["/systeem", "/system"],
  ["/gebruikers", "/users"],
  ["/activiteiten", "/activity"],
  ["/instellingen", "/settings"],
]

const config = {
  allowedDevOrigins: ["admin.localhost"],
  poweredByHeader: false,
  async redirects() {
    return legacyPaths.map(([source, destination]) => ({ source, destination, permanent: true }))
  },
}

export default config
