"use client"

import ShopImage from "next/image"
import {useEffect, useRef, useState} from "react"
import dynamic from "next/dynamic"
import {useRouter} from "next/navigation"
import {ArrowLeft, Pencil, Plus, Save, Star, Trash2} from "lucide-react"
import {toast} from "sonner"
import {Button} from "@/components/ui/button"
import {ImagePickerDialog} from "@/components/admin/image-picker-dialog"
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from "@/components/ui/dialog"
import type {Collection, Product, ProductOption} from "@/lib/types"
import {slugify} from "@/lib/utils"
import { useTranslations } from "next-intl"

const TinyMCEEditor = dynamic(
    () => import("@tinymce/tinymce-react").then((mod) => mod.Editor),
    {ssr: false}
)

type ProductFormProps = {
    collections: Collection[]
    initialProduct?: Product
    options: ProductOption[]
}

type UploadedLibraryImage = {
    id: string
    url: string
    name: string
    width: number
    height: number
}

const SOURCE_MAX_BYTES = 10 * 1024 * 1024
const TARGET_MAX_BYTES = 1_500_000
const TARGET_BASE_WIDTH = 1200
const TARGET_BASE_HEIGHT = 1600
const TARGET_BASE_LANDSCAPE_WIDTH = 1600
const TARGET_BASE_LANDSCAPE_HEIGHT = 1200

function getBaseDimensions(width: number, height: number) {
    if (width > 0 && height > 0 && width >= height) {
        return {width: TARGET_BASE_LANDSCAPE_WIDTH, height: TARGET_BASE_LANDSCAPE_HEIGHT}
    }
    return {width: TARGET_BASE_WIDTH, height: TARGET_BASE_HEIGHT}
}

function clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, value))
}

function formatDecimalInput(value: number | undefined) {
    if (typeof value !== "number" || Number.isNaN(value)) return ""
    return String(value)
}

function parseDecimalInput(value: string) {
    const normalized = value.trim().replace(",", ".")
    if (!normalized) return null
    const parsed = Number(normalized)
    return Number.isFinite(parsed) ? parsed : null
}

function parseIntegerInput(value: string) {
    const normalized = value.trim()
    if (!normalized) return null
    if (!/^\d+$/.test(normalized)) return null
    const parsed = Number(normalized)
    return Number.isInteger(parsed) ? parsed : null
}

function getCoverRenderMetrics(
    sourceWidth: number,
    sourceHeight: number,
    targetWidth: number,
    targetHeight: number,
    zoomPercent: number,
    offsetX: number,
    offsetY: number
) {
    const baseCoverScale = Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight)
    const zoom = Math.max(1, zoomPercent / 100)
    const renderScale = baseCoverScale * zoom
    const drawWidth = Math.round(sourceWidth * renderScale)
    const drawHeight = Math.round(sourceHeight * renderScale)
    const maxOffsetX = Math.max(0, (drawWidth - targetWidth) / 2)
    const maxOffsetY = Math.max(0, (drawHeight - targetHeight) / 2)
    const clampedOffsetX = clamp(offsetX, -maxOffsetX, maxOffsetX)
    const clampedOffsetY = clamp(offsetY, -maxOffsetY, maxOffsetY)
    const drawX = Math.round((targetWidth - drawWidth) / 2 + clampedOffsetX)
    const drawY = Math.round((targetHeight - drawHeight) / 2 + clampedOffsetY)

    return {
        drawWidth,
        drawHeight,
        drawX,
        drawY,
        clampedOffsetX,
        clampedOffsetY,
    }
}

export function ProductFormPage({collections, initialProduct, options}: ProductFormProps) {
    const t = useTranslations()
    const router = useRouter()
    const [submitting, setSubmitting] = useState(false)
    const [uploadingImage, setUploadingImage] = useState(false)
    const [imageMessage, setImageMessage] = useState<string>("")
    const [submitMessage, setSubmitMessage] = useState<string>("")

    const [imageDialogOpen, setImageDialogOpen] = useState(false)
    const [editingImageIndex, setEditingImageIndex] = useState<number | null>(null)
    const [dialogImagePreview, setDialogImagePreview] = useState("")
    const [dialogOutputPreview, setDialogOutputPreview] = useState("")
    const [dialogObjectUrl, setDialogObjectUrl] = useState<string | null>(null)
    const [dialogImageName, setDialogImageName] = useState("")
    const [dialogResizeScale, setDialogResizeScale] = useState(100)
    const [dialogOffsetX, setDialogOffsetX] = useState(0)
    const [dialogOffsetY, setDialogOffsetY] = useState(0)
    const [dialogNaturalWidth, setDialogNaturalWidth] = useState(0)
    const [dialogNaturalHeight, setDialogNaturalHeight] = useState(0)
    const [dialogMessage, setDialogMessage] = useState("")
    const [libraryImages, setLibraryImages] = useState<UploadedLibraryImage[]>([])
    const [loadingLibrary, setLoadingLibrary] = useState(false)
    const [libraryMessage, setLibraryMessage] = useState("")
    const dialogBase = getBaseDimensions(dialogNaturalWidth, dialogNaturalHeight)
    const previewFrameRef = useRef<HTMLDivElement | null>(null)
    const dragStateRef = useRef<{
        pointerId: number;
        startX: number;
        startY: number;
        startOffsetX: number;
        startOffsetY: number
    } | null>(null)

    const [form, setForm] = useState<Omit<Product, "id">>(
        initialProduct
            ? {
                ...initialProduct,
                images: initialProduct.images.length ? initialProduct.images : [],
                imageAlts: initialProduct.imageAlts?.length
                    ? initialProduct.imageAlts
                    : initialProduct.images.map((_, idx) => `${initialProduct.name} image ${idx + 1}`),
                variants: initialProduct.variants ?? [],
                details: initialProduct.details ?? [],
            }
            : {
                slug: "",
                name: "",
                sku: "",
                price: 0,
                stock: 0,
                collectionSlug: collections[0]?.slug ?? "women",
                images: [],
                imageAlts: [],
                variants: [],
                description: "<p></p>",
                seoTitle: "",
                seoDescription: "",
                details: [],
                tags: [],
                isFeatured: false,
                isNew: false,
                isBestseller: false,
            }
    )
    const [tagsInput, setTagsInput] = useState(() => form.tags.join(", "))
    const [priceInput, setPriceInput] = useState(() => formatDecimalInput(form.price))
    const [originalPriceInput, setOriginalPriceInput] = useState(() => formatDecimalInput(form.originalPrice))
    const [stockInput, setStockInput] = useState(() => String(form.stock))

    useEffect(() => {
        return () => {
            if (dialogObjectUrl) URL.revokeObjectURL(dialogObjectUrl)
        }
    }, [dialogObjectUrl])

    useEffect(() => {
        let cancelled = false

        async function loadLibrary() {
            setLoadingLibrary(true)
            setLibraryMessage("")
            const response = await fetch("/api/admin/uploads", {cache: "no-store"}).catch(() => null)
            if (cancelled) return
            setLoadingLibrary(false)
            if (!response?.ok) {
                setLibraryMessage(t("productForm.libraryFailed"))
                return
            }
            const data = (await response.json().catch(() => null)) as { items?: UploadedLibraryImage[] } | null
            setLibraryImages(Array.isArray(data?.items) ? data.items : [])
        }

        void loadLibrary()
        return () => {
            cancelled = true
        }
    }, [t])

    const pickerItems = libraryImages.map((image) => ({text: image.name || image.id, value: image.url}))

    function selectPickerImage(imageUrl: string, index: number | null = null) {
        if (!imageUrl) {
            if (index !== null) setForm((prev) => ({...prev, images: prev.images.filter((_, itemIndex) => itemIndex !== index), imageAlts: prev.imageAlts.filter((_, itemIndex) => itemIndex !== index)}))
            return
        }
        const imageName = libraryImages.find((image) => image.url === imageUrl)?.name || `${form.name || "Product"} image`
        setForm((prev) => index === null
            ? {...prev, images: [...prev.images, imageUrl], imageAlts: [...prev.imageAlts, imageName]}
            : {...prev, images: prev.images.map((image, itemIndex) => itemIndex === index ? imageUrl : image), imageAlts: prev.imageAlts.map((alt, itemIndex) => itemIndex === index ? imageName : alt)})
        setImageMessage(t("productForm.imageSelected"))
    }

    function onNameChange(value: string) {
        setForm((prev) => ({
            ...prev,
            name: value,
            slug: slugify(value),
        }))
    }

    function addVariant() {
        setForm((prev) => ({...prev, variants: [...prev.variants, {id: crypto.randomUUID(), optionValues: {}, sku: "", price: prev.price, stock: 0}]}))
    }
    function updateVariant(index: number, field: "sku" | "price" | "stock" | "options", value: string) {
        setForm((prev) => ({...prev, variants: prev.variants.map((variant, i) => i !== index ? variant : field === "options"
            ? {...variant, optionValues: Object.fromEntries(value.split(",").map(part => part.split(":").map(v => v.trim())).filter(pair => pair.length === 2 && pair[0] && pair[1]))}
            : {...variant, [field]: field === "sku" ? value : Math.max(0, Number(value) || 0)})}))
    }
    function removeVariant(index: number) { setForm((prev) => ({...prev, variants: prev.variants.filter((_, i) => i !== index)})) }
    function updateVariantOption(index: number, option: string, value: string) {
        setForm((prev) => ({...prev, variants: prev.variants.map((variant, i) => i === index ? {...variant, optionValues: {...variant.optionValues, [option]: value}} : variant)}))
    }

    function updateDetail(index: number, field: "label" | "content", value: string) {
        setForm((prev) => ({
            ...prev,
            details: prev.details.map((detail, i) => (i === index ? {...detail, [field]: value} : detail)),
        }))
    }

    function addDetail() {
        setForm((prev) => ({...prev, details: [...prev.details, {label: "", content: ""}]}))
    }

    function removeDetail(index: number) {
        setForm((prev) => ({...prev, details: prev.details.filter((_, i) => i !== index)}))
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        setSubmitMessage("")
        if (form.images.filter(Boolean).length === 0) {
            setImageMessage(t("productForm.imageRequired"))
            toast.error(t("productForm.imageRequired"))
            return
        }

        setSubmitting(true)

        const parsedPrice = parseDecimalInput(priceInput)
        const parsedOriginalPrice = originalPriceInput.trim() ? parseDecimalInput(originalPriceInput) : undefined
        const parsedStock = parseIntegerInput(stockInput)

        if (parsedPrice == null || parsedPrice < 0) {
            setSubmitting(false)
            setSubmitMessage(t("productForm.invalidPrice"))
            toast.error(t("productForm.invalidPrice"))
            return
        }

        if (parsedOriginalPrice === null || (typeof parsedOriginalPrice === "number" && parsedOriginalPrice < 0)) {
            setSubmitting(false)
            setSubmitMessage(t("productForm.invalidOriginalPrice"))
            toast.error(t("productForm.invalidOriginalPrice"))
            return
        }

        if (form.variants.length === 0 && (parsedStock == null || parsedStock < 0)) {
            setSubmitting(false)
            setSubmitMessage(t("productForm.invalidStock"))
            toast.error(t("productForm.invalidStock"))
            return
        }

        const cleanImages = form.images
            .map((image) => image?.trim())
            .filter((image): image is string => Boolean(image))

        const cleanImageAlts = cleanImages.map((_, idx) => form.imageAlts[idx]?.trim() || `${form.name || "Product"} image ${idx + 1}`)
        const cleanTags = Array.from(new Set(tagsInput.split(",").map((tag) => tag.trim()).filter(Boolean)))
        const totalStock = form.variants.length
            ? form.variants.reduce((sum, variant) => sum + variant.stock, 0)
            : (parsedStock ?? 0)

        const payload = {
            ...form,
            price: parsedPrice,
            stock: totalStock,
            originalPrice: parsedOriginalPrice,
            images: cleanImages,
            imageAlts: cleanImageAlts,
            tags: cleanTags,
            variants: form.variants.filter((variant) => Object.keys(variant.optionValues).length > 0),
            details: form.details.filter((d) => d.label && d.content),
        }

        const response = await fetch("/api/admin/products", {
            method: initialProduct ? "PATCH" : "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(initialProduct ? {id: initialProduct.id, ...payload} : payload),
        })

        setSubmitting(false)
        if (response.ok) {
            const data = (await response.json().catch(() => null)) as { id?: string } | null
            setSubmitMessage(t("productForm.saved"))
            toast.success(initialProduct ? t("productForm.updated") : t("productForm.created"))
            if (!initialProduct && data?.id) {
                router.push(`/admin/products/${data.id}/edit`)
            } else {
                router.refresh()
            }
            return
        }

        const data = (await response.json().catch(() => null)) as { error?: string } | null
        const message = data?.error || t("productForm.saveFailed")
        setSubmitMessage(message)
        toast.error(message)
    }

    function resetImageDialog() {
        if (dialogObjectUrl) URL.revokeObjectURL(dialogObjectUrl)
        setDialogObjectUrl(null)
        setDialogImagePreview("")
        setDialogOutputPreview("")
        setDialogImageName("")
        setDialogResizeScale(100)
        setDialogOffsetX(0)
        setDialogOffsetY(0)
        setDialogNaturalWidth(0)
        setDialogNaturalHeight(0)
        setDialogMessage("")
        setEditingImageIndex(null)
    }

    function openAddImageDialog() {
        resetImageDialog()
        setDialogImageName(form.name || "Product image")
        setImageDialogOpen(true)
    }

    function openEditImageDialog(index: number) {
        resetImageDialog()
        setEditingImageIndex(index)
        setDialogImagePreview(form.images[index] || "")
        setDialogImageName(form.imageAlts[index] || `${form.name || "Product"} image ${index + 1}`)
        setImageDialogOpen(true)
    }

    function extractUploadId(url: string): string | null {
        const match = url.match(/^\/api\/uploads\/([0-9a-f-]{36})$/i)
        return match?.[1] ?? null
    }

    async function removeImage(index: number) {
        const url = form.images[index]
        setForm((prev) => ({
            ...prev,
            images: prev.images.filter((_, i) => i !== index),
            imageAlts: prev.imageAlts.filter((_, i) => i !== index),
        }))

        const imageId = url ? extractUploadId(url) : null
        if (!imageId) return

        await fetch("/api/admin/uploads", {
            method: "DELETE",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({id: imageId}),
        }).catch(() => null)
    }

    function setPrimaryImage(index: number) {
        setForm((prev) => {
            if (index <= 0 || index >= prev.images.length) return prev
            const nextImages = [...prev.images]
            const nextImageAlts = [...prev.imageAlts]
            const [primaryImage] = nextImages.splice(index, 1)
            const [primaryAlt] = nextImageAlts.splice(index, 1)
            if (!primaryImage) return prev
            nextImages.unshift(primaryImage)
            nextImageAlts.unshift(primaryAlt || `${prev.name || "Product"} image`)
            return {...prev, images: nextImages, imageAlts: nextImageAlts}
        })
    }

    function applyLibraryImage(image: UploadedLibraryImage) {
        setForm((prev) => {
            if (editingImageIndex === null) {
                return {
                    ...prev,
                    images: [...prev.images, image.url],
                    imageAlts: [...prev.imageAlts, image.name || `${prev.name || "Product"} image`],
                }
            }

            return {
                ...prev,
                images: prev.images.map((img, idx) => (idx === editingImageIndex ? image.url : img)),
                imageAlts: prev.imageAlts.map((alt, idx) =>
                    idx === editingImageIndex ? image.name || `${prev.name || "Product"} image` : alt
                ),
            }
        })
        setImageDialogOpen(false)
        resetImageDialog()
        setImageMessage(t("productForm.imageSelected"))
    }

    function handleDialogFileChange(file: File) {
        if (file.size > SOURCE_MAX_BYTES) {
            setDialogMessage(t("productForm.sourceTooLarge"))
            return
        }

        if (dialogObjectUrl) URL.revokeObjectURL(dialogObjectUrl)
        const objectUrl = URL.createObjectURL(file)
        setDialogObjectUrl(objectUrl)
        setDialogImagePreview(objectUrl)
        setDialogOffsetX(0)
        setDialogOffsetY(0)
        setDialogResizeScale(100)
        setDialogMessage("")
    }

    function handlePreviewPointerDown(event: React.PointerEvent<HTMLDivElement>) {
        if (!dialogImagePreview) return
        dragStateRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            startOffsetX: dialogOffsetX,
            startOffsetY: dialogOffsetY,
        }
        event.currentTarget.setPointerCapture(event.pointerId)
    }

    function handlePreviewPointerMove(event: React.PointerEvent<HTMLDivElement>) {
        const dragState = dragStateRef.current
        if (!dragState || dragState.pointerId !== event.pointerId) return
        if (!previewFrameRef.current || dialogNaturalWidth <= 0 || dialogNaturalHeight <= 0) return

        const rect = previewFrameRef.current.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return

        const deltaX = event.clientX - dragState.startX
        const deltaY = event.clientY - dragState.startY

        const mappedDeltaX = deltaX * (dialogBase.width / rect.width)
        const mappedDeltaY = deltaY * (dialogBase.height / rect.height)

        const nextOffsetX = dragState.startOffsetX + mappedDeltaX
        const nextOffsetY = dragState.startOffsetY + mappedDeltaY
        const metrics = getCoverRenderMetrics(
            dialogNaturalWidth,
            dialogNaturalHeight,
            dialogBase.width,
            dialogBase.height,
            dialogResizeScale,
            nextOffsetX,
            nextOffsetY
        )

        setDialogOffsetX(metrics.clampedOffsetX)
        setDialogOffsetY(metrics.clampedOffsetY)
    }

    function handlePreviewPointerEnd(event: React.PointerEvent<HTMLDivElement>) {
        if (dragStateRef.current?.pointerId === event.pointerId) {
            dragStateRef.current = null
            event.currentTarget.releasePointerCapture(event.pointerId)
        }
    }

    async function toWebpBlob(canvas: HTMLCanvasElement, quality: number) {
        return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality))
    }

    useEffect(() => {
        let cancelled = false

        async function buildOutputPreview() {
            if (!dialogImagePreview) {
                setDialogOutputPreview("")
                return
            }

            const img = document.createElement("img")
            img.src = dialogImagePreview
            await new Promise<void>((resolve, reject) => {
                img.onload = () => resolve()
                img.onerror = () => reject(new Error("Failed to load image"))
            }).catch(() => undefined)
            if (cancelled) return
            setDialogNaturalWidth(img.naturalWidth)
            setDialogNaturalHeight(img.naturalHeight)

            const base = getBaseDimensions(img.naturalWidth, img.naturalHeight)
            const targetW = base.width
            const targetH = base.height
            const metrics = getCoverRenderMetrics(
                img.naturalWidth,
                img.naturalHeight,
                targetW,
                targetH,
                dialogResizeScale,
                dialogOffsetX,
                dialogOffsetY
            )
            if (!cancelled) {
                if (metrics.clampedOffsetX !== dialogOffsetX) setDialogOffsetX(metrics.clampedOffsetX)
                if (metrics.clampedOffsetY !== dialogOffsetY) setDialogOffsetY(metrics.clampedOffsetY)
            }

            const canvas = document.createElement("canvas")
            canvas.width = targetW
            canvas.height = targetH
            const ctx = canvas.getContext("2d")
            if (!ctx) return
            ctx.drawImage(img, metrics.drawX, metrics.drawY, metrics.drawWidth, metrics.drawHeight)
            if (!cancelled) {
                setDialogOutputPreview(canvas.toDataURL("image/webp", 0.84))
            }
        }

        void buildOutputPreview()
        return () => {
            cancelled = true
        }
    }, [dialogImagePreview, dialogResizeScale, dialogOffsetX, dialogOffsetY])

    async function buildResizedFileFromPreview(
        previewUrl: string,
        imageName: string,
        zoomPercent: number,
        offsetX: number,
        offsetY: number
    ): Promise<File | null> {
        const img = document.createElement("img")
        img.src = previewUrl
        await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve()
            img.onerror = () => reject(new Error("Failed to load image"))
        })

        const base = getBaseDimensions(img.naturalWidth, img.naturalHeight)
        const targetW = base.width
        const targetH = base.height
        const metrics = getCoverRenderMetrics(
            img.naturalWidth,
            img.naturalHeight,
            targetW,
            targetH,
            zoomPercent,
            offsetX,
            offsetY
        )

        const canvas = document.createElement("canvas")
        canvas.width = targetW
        canvas.height = targetH
        const ctx = canvas.getContext("2d")
        if (!ctx) return null

        ctx.drawImage(img, metrics.drawX, metrics.drawY, metrics.drawWidth, metrics.drawHeight)

        let blob = await toWebpBlob(canvas, 0.84)
        if (!blob) return null
        if (blob.size > TARGET_MAX_BYTES) {
            blob = await toWebpBlob(canvas, 0.72)
            if (!blob || blob.size > TARGET_MAX_BYTES) {
                setDialogMessage(t("productForm.outputTooLarge"))
                return null
            }
        }

        const safeName = imageName.trim() || "Product image"
        return new File([blob], `${safeName.replace(/\s+/g, "-").toLowerCase()}.webp`, {type: "image/webp"})
    }

    async function uploadPreparedImage(file: File, name: string): Promise<{ url: string; name: string } | null> {
        const body = new FormData()
        body.append("file", file)
        body.append("name", name)

        const response = await fetch("/api/admin/uploads", {
            method: "POST",
            body,
        })

        if (!response.ok) return null

        const data = (await response.json()) as { url?: string; name?: string }
        if (typeof data.url !== "string" || data.url.length === 0) return null
        return {
            url: data.url,
            name: typeof data.name === "string" && data.name.trim() ? data.name.trim() : name,
        }
    }

    async function applyImageDialog() {
        setDialogMessage("")
        if (!dialogImagePreview) {
            setDialogMessage(t("productForm.chooseImage"))
            return
        }

        const cleanName = dialogImageName.trim() || `${form.name || "Product"} image`
        setUploadingImage(true)

        const resizedFile = await buildResizedFileFromPreview(
            dialogImagePreview,
            cleanName,
            dialogResizeScale,
            dialogOffsetX,
            dialogOffsetY
        ).catch(() => null)
        if (!resizedFile) {
            setUploadingImage(false)
            if (!dialogMessage) setDialogMessage(t("productForm.resizeFailed"))
            return
        }

        const uploaded = await uploadPreparedImage(resizedFile, cleanName)
        setUploadingImage(false)

        if (!uploaded) {
            setDialogMessage(t("productForm.uploadFailed"))
            return
        }

        setForm((prev) => {
            if (editingImageIndex === null) {
                return {
                    ...prev,
                    images: [...prev.images, uploaded.url],
                    imageAlts: [...prev.imageAlts, uploaded.name],
                }
            }

            return {
                ...prev,
                images: prev.images.map((img, idx) => (idx === editingImageIndex ? uploaded.url : img)),
                imageAlts: prev.imageAlts.map((alt, idx) => (idx === editingImageIndex ? uploaded.name : alt)),
            }
        })

        if (editingImageIndex !== null) {
            const oldUrl = form.images[editingImageIndex]
            const oldId = oldUrl ? extractUploadId(oldUrl) : null
            const newId = extractUploadId(uploaded.url)
            if (oldId && oldId !== newId) {
                await fetch("/api/admin/uploads", {
                    method: "DELETE",
                    headers: {"Content-Type": "application/json"},
                    body: JSON.stringify({id: oldId}),
                }).catch(() => null)
            }
        }

        setImageDialogOpen(false)
        resetImageDialog()
        setImageMessage(t("productForm.imageSaved"))
    }

    return (
        <form onSubmit={handleSubmit} className="admin-compact-form -m-4 flex h-[calc(100%+2rem)] flex-col bg-background pb-20 sm:-m-6 sm:h-[calc(100%+3rem)] md:pb-0 lg:-m-8 lg:h-[calc(100%+4rem)]">
            <header className="shrink-0 border-b border-border px-3 py-1.5 lg:px-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                        <Button type="button" variant="ghost" size="icon" className="shrink-0"
                                aria-label={t("productForm.back")}
                                onClick={() => router.push("/admin/products")}>
                            <ArrowLeft className="h-4 w-4"/>
                        </Button>
                        <div className="hidden h-5 w-px bg-border md:block"/>
                        <div className="w-full">
                            <input
                                className="h-9 w-full rounded-md border border-border px-3"
                                placeholder={t("productForm.title")}
                                value={form.name}
                                onChange={(e) => onNameChange(e.target.value)}
                                required/>
                        </div>
                    </div>
                    <div className="hidden shrink-0 flex-wrap items-center gap-2 md:flex">
                        <Button type="button" variant="outline" onClick={() => router.push("/admin/products")}>
                            {t("productForm.cancel")}
                        </Button>
                        <Button type="submit" disabled={submitting}>
                            <Save className="mr-2 h-4 w-4"/>
                            {submitting ? t("productForm.saving") : initialProduct ? t("productForm.save") : t("productForm.create")}
                        </Button>
                    </div>
                </div>
            </header>

            <div className="fixed inset-x-3 bottom-3 z-50 flex gap-2 rounded-2xl border border-border bg-background/95 p-2 shadow-xl backdrop-blur md:hidden">
                <Button type="button" variant="outline" className="flex-1" onClick={() => router.push("/admin/products")}>
                    {t("productForm.cancel")}
                </Button>
                <Button type="submit" className="flex-1" disabled={submitting}>
                    <Save className="mr-2 h-4 w-4"/>
                    {submitting ? t("productForm.saving") : initialProduct ? t("productForm.save") : t("productForm.create")}
                </Button>
            </div>

            <div className="flex-1 overflow-y-auto xl:min-h-0 xl:overflow-hidden">
                <div className="grid h-auto xl:h-full xl:min-h-0 xl:grid-cols-[minmax(0,1fr)_360px]">
                    <div className="overflow-visible p-3 lg:p-4 xl:min-h-0 xl:overflow-y-auto">
                        <div className="space-y-3">


                            <div className="space-y-1">
                                <label className="text-xs font-medium text-muted-foreground">{t("productForm.description")}</label>
                                <TinyMCEEditor
                                    apiKey={process.env.NEXT_PUBLIC_TINYMCE_API_KEY || "no-api-key"}
                                    value={form.description}
                                    onEditorChange={(value) => setForm({...form, description: value})}
                                    init={{
                                        height: 300,
                                        menubar: false,
                                        plugins: [
                                            "advlist",
                                            "autolink",
                                            "lists",
                                            "link",
                                            "charmap",
                                            "preview",
                                            "searchreplace",
                                            "visualblocks",
                                            "code",
                                            "fullscreen",
                                            "insertdatetime",
                                            "table",
                                            "wordcount",
                                        ],
                                        toolbar:
                                            "undo redo | blocks | bold italic underline | forecolor | alignleft aligncenter alignright | bullist numlist | link table | removeformat code",
                                        content_style:
                                            "body { font-family: Inter, system-ui, sans-serif; font-size: 14px; }",
                                    }}
                                />
                            </div>

                            <div className="space-y-2 rounded-md border border-border p-3">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="text-sm font-medium">{t("productForm.details")}</p>
                                        <p className="text-xs text-muted-foreground">{t("productForm.detailsHelp")}</p>
                                    </div>
                                    <Button type="button" variant="outline" size="sm" onClick={addDetail}>
                                        <Plus className="mr-1 h-3.5 w-3.5"/>
                                        {t("productForm.add")}
                                    </Button>
                                </div>
                                {form.details.length ? form.details.map((detail, idx) => (
                                    <div key={`detail-${idx}`} className="grid gap-2 py-1 md:grid-cols-[220px_minmax(0,1fr)_auto]">
                                        <input
                                            className="h-9 min-w-0 rounded-md border border-border px-2"
                                            value={detail.label}
                                            onChange={(e) => updateDetail(idx, "label", e.target.value)}
                                            placeholder={t("productForm.detailTitle")}
                                            aria-label={`Detail ${idx + 1} title`}
                                        />
                                        <textarea
                                            className="h-9 min-w-0 resize-none rounded-md border border-border px-2 py-2 text-sm"
                                            value={detail.content}
                                            onChange={(e) => updateDetail(idx, "content", e.target.value)}
                                            placeholder={t("productForm.detailContent")}
                                            aria-label={`Detail ${idx + 1} content`}
                                        />
                                        <Button type="button" variant="outline" size="sm" onClick={() => removeDetail(idx)}>
                                            <Trash2 className="h-3.5 w-3.5"/>
                                        </Button>
                                    </div>
                                )) : (
                                    <p className="text-xs text-muted-foreground">{t("productForm.noDetails")}</p>
                                )}
                            </div>

                            <div className="space-y-3 rounded-md border border-border p-3">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-medium text-muted-foreground">{t("productForm.images")}</label>
                                    <ImagePickerDialog value="" items={pickerItems} onChange={(imageUrl) => selectPickerImage(imageUrl)} trigger={<Button type="button" size="sm"><Plus className="mr-1 h-3.5 w-3.5"/>{t("productForm.addImage")}</Button>} />
                                </div>
                                {/*<p className="text-xs text-muted-foreground">*/}
                                {/*  Images are optimized for web (WebP, strict size target). Use the popup to resize before upload.*/}
                                {/*</p>*/}
                                {imageMessage ? <p className="text-xs text-muted-foreground">{imageMessage}</p> : null}

                                {form.images.length ? (
                                    <div className="grid auto-rows-min items-start gap-3 md:grid-cols-6">
                                        {form.images.map((imageUrl, index) => (
                                            <div
                                                key={`${imageUrl}-${index}`}
                                                className={`space-y-2 rounded-md border border-border p-2 `}
                                            >
                                                <div
                                                    className={`overflow-hidden rounded-md bg-secondary min-h-[120px]`}>
                                                    <ShopImage unoptimized width={600} height={600}
                                                        src={imageUrl}
                                                        alt={form.imageAlts[index] || `${form.name || "Product"} image ${index + 1}`}
                                                        className="h-auto w-full object-contain"
                                                        loading="lazy"
                                                    />
                                                </div>

                                                <div className="space-y-2">
                                                    <p className="truncate text-sm font-medium">
                                                        {form.imageAlts[index] || `${form.name || "Product"} image ${index + 1}`}
                                                    </p>
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <span
                                                            className="text-xs text-muted-foreground">{index === 0 ? t("productForm.primaryImage") : `${t("productForm.image")} ${index + 1}`}</span>
                                                        <div className="flex items-center gap-2">
                                                            <ImagePickerDialog value={imageUrl} items={pickerItems} onChange={(nextImage) => selectPickerImage(nextImage, index)} trigger={<Button type="button" size="sm" variant="outline"><Pencil className="h-3.5 w-3.5"/></Button>} />
                                                            {index !== 0 ? (
                                                                <Button type="button" size="sm" variant="outline"
                                                                        aria-label={`Set image ${index + 1} as primary`}
                                                                        onClick={() => setPrimaryImage(index)}>
                                                                    <Star className="h-3.5 w-3.5"/>
                                                                </Button>
                                                            ) : null}
                                                            <Button type="button" size="sm" variant="outline"
                                                                    onClick={() => void removeImage(index)}>
                                                                <Trash2 className="h-3.5 w-3.5"/>
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-xs text-muted-foreground">{t("productForm.noImages")}</p>
                                )}
                            </div>
                        </div>
                    </div>

                    <aside
                        className="overflow-visible border-t border-border bg-background p-3 lg:p-4 xl:min-h-0 xl:overflow-y-auto xl:border-t-0 xl:border-l">
                        <div className="space-y-3">
                            <h3 className="text-sm font-semibold">{t("productForm.settings")}</h3>

                            <div>
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-muted-foreground">{t("productForm.collection")}</label>
                                    <select
                                        className="h-10 w-full rounded-md border border-border bg-background px-3"
                                        value={form.collectionSlug}
                                        onChange={(e) => setForm({...form, collectionSlug: e.target.value})}
                                    >
                                        {collections.map((c) => (
                                            <option key={c.slug} value={c.slug}>
                                                {c.title}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-medium text-muted-foreground">{t("productForm.sku")}</label>
                                <input className="h-10 w-full rounded-md border border-border px-3" value={form.sku ?? ""} onChange={(e) => setForm({...form, sku: e.target.value})} placeholder={t("productForm.skuPlaceholder")} maxLength={100} />
                                <p className="text-xs text-muted-foreground">{t("productForm.skuHelp")}</p>
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs font-medium text-muted-foreground">{t("productForm.seoTags")}</label>
                                <input
                                    className="h-10 w-full rounded-md border border-border px-3"
                                    placeholder={t("productForm.seoPlaceholder")}
                                    value={tagsInput}
                                    onChange={(e) => setTagsInput(e.target.value)}
                                />
                            </div>

                            <div className="space-y-3">
                                <div>
                                    <p className="text-sm font-medium">{t("productForm.seo")}</p>
                                    <p className="text-xs text-muted-foreground">{t("productForm.seoHelp")}</p>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-muted-foreground" htmlFor="seo-title">{t("productForm.seoTitle")}</label>
                                    <input
                                        id="seo-title"
                                        className="h-9 w-full rounded-md border border-border px-2"
                                        value={form.seoTitle ?? ""}
                                        onChange={(event) => setForm({...form, seoTitle: event.target.value})}
                                        placeholder={form.name || t("productForm.seoTitlePlaceholder")}
                                    />
                                    <p className={`text-xs ${(form.seoTitle?.length ?? 0) > 60 ? "text-amber-600" : "text-muted-foreground"}`}>
                                        {(form.seoTitle?.length ?? 0)}/60{(form.seoTitle?.length ?? 0) > 60 ? ` — ${t("productForm.seoTitleWarning")}` : ""}
                                    </p>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-muted-foreground" htmlFor="seo-description">{t("productForm.seoDescription")}</label>
                                    <textarea
                                        id="seo-description"
                                        className="min-h-20 w-full resize-y rounded-md border border-border px-2 py-2 text-sm"
                                        value={form.seoDescription ?? ""}
                                        onChange={(event) => setForm({...form, seoDescription: event.target.value})}
                                        placeholder={t("productForm.seoDescriptionPlaceholder")}
                                    />
                                </div>
                            </div>

                            <div className="grid gap-2 sm:grid-cols-2">
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-muted-foreground">{t("productForm.price")}</label>
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        className="h-10 w-full rounded-md border border-border px-3"
                                        value={priceInput}
                                        onChange={(e) => setPriceInput(e.target.value)}
                                        required
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-medium text-muted-foreground">{t("productForm.originalPrice")}</label>
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        className="h-10 w-full rounded-md border border-border px-3"
                                        value={originalPriceInput}
                                        onChange={(e) => setOriginalPriceInput(e.target.value)}
                                    />
                                </div>
                            </div>

                            {form.variants.length === 0 ? <div className="space-y-1">
                                <label className="text-xs font-medium text-muted-foreground">{t("productForm.stock")}</label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    className="h-10 w-full rounded-md border border-border px-3"
                                    value={stockInput}
                                    onChange={(e) => setStockInput(e.target.value)}
                                    required
                                />
                            </div> : null}

                            <div className="space-y-2 rounded-md border border-border p-3">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm font-medium">{t("productForm.variants")}</p>
                                    <Button type="button" variant="outline" size="sm" onClick={addVariant}>
                                        <Plus className="mr-1 h-3.5 w-3.5"/>
                                        {t("productForm.add")}
                                    </Button>
                                </div>
                                {form.variants.map((variant, idx) => (
                                    <div key={variant.id} className="grid grid-cols-[1fr_90px_80px_auto] gap-2">
                                        <div className="flex flex-wrap gap-1">{options.map(option => <select key={option.id} className="h-9 min-w-28 rounded-md border bg-background px-2" value={variant.optionValues[option.name] ?? ""} onChange={e=>updateVariantOption(idx,option.name,e.target.value)}><option value="">{option.name}</option>{option.values.map(value=><option key={value.id} value={value.label}>{value.label}</option>)}</select>)}</div>
                                        <input type="number" min="0" step="0.01" className="h-9 rounded-md border px-2" value={variant.price || ""} onChange={(e)=>updateVariant(idx,"price",e.target.value)} placeholder={t("productForm.price")} aria-label={t("productForm.price")}/>
                                        <input type="number" min="0" step="1" className="h-9 rounded-md border px-2" value={variant.stock || ""} onChange={(e)=>updateVariant(idx,"stock",e.target.value)} placeholder={t("productForm.quantity")} aria-label={t("productForm.quantity")}/>
                                        <Button type="button" variant="outline" size="sm" className="shrink-0"
                                                onClick={() => removeVariant(idx)}>
                                            <Trash2 className="h-3.5 w-3.5"/>
                                        </Button>
                                    </div>
                                ))}
                            </div>

                            <div className="space-y-2 rounded-md border border-border p-3 text-sm">
                                <label className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={form.isFeatured}
                                        onChange={(e) => setForm({...form, isFeatured: e.target.checked})}
                                    />
                                    {t("productForm.featured")}
                                </label>
                                <label className="flex items-center gap-2">
                                    <input type="checkbox" checked={form.isNew}
                                           onChange={(e) => setForm({...form, isNew: e.target.checked})}/>
                                    {t("productForm.new")}
                                </label>
                                <label className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={form.isBestseller}
                                        onChange={(e) => setForm({...form, isBestseller: e.target.checked})}
                                    />
                                    {t("productForm.bestseller")}
                                </label>
                            </div>
                        </div>
                    </aside>
                </div>
            </div>

            <Dialog
                open={imageDialogOpen}
                onOpenChange={(open) => {
                    setImageDialogOpen(open)
                    if (!open) resetImageDialog()
                }}
            >
                <DialogContent className="max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>{editingImageIndex === null ? t("productForm.addProductImage") : t("productForm.editProductImage")}</DialogTitle>
                        <DialogDescription>
                            {t("productForm.imageHelp")}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-3">
                        <input
                            type="file"
                            accept="image/*"
                            className="h-10 w-full rounded-md border border-border px-3 py-2 text-sm"
                            onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) handleDialogFileChange(file)
                            }}
                        />
                        <div className="space-y-2 rounded-md border border-border p-2">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-muted-foreground">{t("productForm.selectUploaded")}</p>
                                {loadingLibrary ? <p className="text-xs text-muted-foreground">{t("productForm.loading")}</p> : null}
                            </div>
                            {libraryMessage ? <p className="text-xs text-destructive">{libraryMessage}</p> : null}
                            {libraryImages.length ? (
                                <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
                                    {libraryImages.map((image) => (
                                        <button
                                            key={image.id}
                                            type="button"
                                            onClick={() => applyLibraryImage(image)}
                                            className={`space-y-1 rounded-md border p-1 text-left transition-colors hover:border-primary ${
                                                dialogImagePreview === image.url ? "border-primary" : "border-border"
                                            }`}
                                        >
                                            <div className="h-16 w-full overflow-hidden rounded bg-secondary">
                                                <ShopImage unoptimized width={600} height={600} src={image.url} alt={image.name}
                                                     className="h-full w-full object-cover" loading="lazy"/>
                                            </div>
                                            <p className="truncate text-[11px] text-muted-foreground">{image.name || "Image"}</p>
                                        </button>
                                    ))}
                                </div>
                            ) : loadingLibrary ? null : (
                                <p className="text-xs text-muted-foreground">{t("productForm.noUploaded")}</p>
                            )}
                        </div>

                        {dialogImagePreview ? (
                            <>
                                <div
                                    ref={previewFrameRef}
                                    className="relative h-[320px] overflow-hidden rounded-md border border-border bg-secondary touch-none"
                                    onPointerDown={handlePreviewPointerDown}
                                    onPointerMove={handlePreviewPointerMove}
                                    onPointerUp={handlePreviewPointerEnd}
                                    onPointerCancel={handlePreviewPointerEnd}
                                >
                                    <div className="flex h-full w-full items-center justify-center overflow-hidden">
                                        <ShopImage unoptimized width={600} height={600}
                                            src={dialogOutputPreview || dialogImagePreview}
                                            alt="Image crop preview"
                                            className="h-full w-full cursor-grab object-contain"
                                            onDragStart={(e) => e.preventDefault()}
                                        />
                                    </div>
                                </div>

                                <div className="grid gap-2 md:grid-cols-[1fr_280px]">
                                    <div className="space-y-1">
                                        <p className="text-xs text-muted-foreground">{t("productForm.zoom")}</p>
                                        <input
                                            type="range"
                                            min={100}
                                            max={240}
                                            step={1}
                                            value={dialogResizeScale}
                                            onChange={(e) => setDialogResizeScale(Number(e.target.value))}
                                            className="w-full"
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            {dialogResizeScale}% • Drag preview to move left/right/up/down
                                        </p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-xs text-muted-foreground">{t("productForm.imageName")}</p>
                                        <input
                                            className="h-9 w-full rounded-md border border-border px-2 text-sm"
                                            value={dialogImageName}
                                            onChange={(e) => setDialogImageName(e.target.value)}
                                            placeholder={t("productForm.imageNamePlaceholder")}
                                        />
                                    </div>
                                </div>

                                <p className="text-xs text-muted-foreground">
                                    Source: {dialogNaturalWidth}x{dialogNaturalHeight} • Output
                                    target: {dialogBase.width}x{dialogBase.height}
                                </p>
                            </>
                        ) : null}

                        {dialogMessage ? <p className="text-xs text-destructive">{dialogMessage}</p> : null}
                    </div>

                    <DialogFooter>
                        <Button type="button" variant="outline"
                                onClick={() => setImageDialogOpen(false)}>{t("productForm.cancel")}</Button>
                        <Button type="button" onClick={() => void applyImageDialog()} disabled={uploadingImage}>
                            {uploadingImage ? t("productForm.uploading") : editingImageIndex === null ? t("productForm.addImage") : t("productForm.saveImage")}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </form>
    )
}
