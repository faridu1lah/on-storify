import { AdminReviewsScreen } from "@/components/admin/reviews-screen"
import { getAdminReviews } from "@/lib/services/reviews.service"

export const dynamic = "force-dynamic"
export default async function AdminReviewsPage() { return <AdminReviewsScreen initialReviews={await getAdminReviews()} /> }
