import {NextResponse} from "next/server"
import {z} from "zod"
import {requireScope} from "@/lib/auth-guard"
import {deleteProductOption,getProductOptions,saveProductOption} from "@/lib/services/product-options.service"
const schema=z.object({
  id:z.string().optional(),
  name:z.string().min(1),
  type:z.enum(["text","color"]),
  values:z.array(z.object({id:z.string(),label:z.string().min(1),colorCode:z.string().optional()})).min(1)
})
export async function GET(){const {error}=await requireScope("products.read");if(error)return error;return NextResponse.json({options:await getProductOptions()})}
export async function POST(req:Request){const {error}=await requireScope("products.write");if(error)return error;try{return NextResponse.json({id:await saveProductOption(schema.parse(await req.json()))})}catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Invalid request"},{status:400})}}
export async function DELETE(req:Request){const {error}=await requireScope("products.write");if(error)return error;const {id}=z.object({id:z.string()}).parse(await req.json());await deleteProductOption(id);return NextResponse.json({ok:true})}
