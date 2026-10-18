import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { sql } from "@/app/lib/db"
import { handleError, AppError } from "@/app/lib/errors"
import { requireAdmin } from "@/app/lib/admin"
import { reviewQuestionSchema } from "@/app/lib/validation"

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) throw new AppError("Unauthorized", 401)
    await requireAdmin(userId)

    const body = await request.json()
    const parsed = reviewQuestionSchema.safeParse(body)
    if (!parsed.success) throw new AppError(parsed.error.message, 400)
    const { questionId, approved } = parsed.data

    const result = await sql`
      UPDATE questions
      SET reviewed = ${approved}, reviewed_by = ${approved ? userId : null}
      WHERE id = ${questionId}
      RETURNING id
    `
    if (result.rows.length === 0) throw new AppError("Question not found", 404)

    return NextResponse.json({
      message: approved ? "Question approved" : "Question flagged for revision",
      questionId,
    })
  } catch (error) {
    return handleError(error)
  }
}
