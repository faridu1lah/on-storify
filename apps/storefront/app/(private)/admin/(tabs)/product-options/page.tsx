import {ProductOptionsScreen} from "@/components/admin/product-options-screen"
import {getProductOptions} from "@/lib/services/product-options.service"
export default async function Page(){return <ProductOptionsScreen initialOptions={await getProductOptions()}/>}
