import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { sql } from "@/app/lib/db"
import { handleError, AppError } from "@/app/lib/errors"
import { answerQuestionSchema } from "@/app/lib/validation"

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { userId } = await auth()
    if (!userId) throw new AppError("Unauthorized", 401)

    const { id: sessionId } = await context.params
    const body = await request.json()
    const parsed = answerQuestionSchema.safeParse(body)
    if (!parsed.success) throw new AppError(parsed.error.message, 400)

    const { questionId, answer } = parsed.data

    const sessionResult = await sql`
      SELECT type, answers, questions, started_at, duration_seconds, status
      FROM sessions WHERE id = ${sessionId} AND user_id = ${userId}
    `
    if (sessionResult.rows.length === 0) throw new AppError("Session not found", 404)
    const session = sessionResult.rows[0] as Record<string, unknown>
    const questionIds = (session.questions as string[]) ?? []
    if (!questionIds.includes(questionId)) throw new AppError("Question not in session", 400)
    if (session.status !== "in-progress") throw new AppError("Session is already completed", 409)

    const durationSeconds = session.duration_seconds as number | null
    const startedAt = session.started_at as string
    if (session.type === "mock-exam" && durationSeconds && startedAt) {
      const deadline = new Date(startedAt).getTime() + durationSeconds * 1000
      if (Date.now() > deadline) throw new AppError("Exam time has expired", 410)
    }

    const result = await sql`
      SELECT correct_answer, rationale, wrong_choice_rationales, choices
      FROM questions WHERE id = ${questionId}
    `
    if (result.rows.length === 0) throw new AppError("Question not found", 404)

    const row = result.rows[0] as Record<string, unknown>
    const choices = (row.choices as Array<{ key: string; text: string }>) ?? []
    if (!choices.some((choice) => choice.key === answer)) {
      throw new AppError("Answer is not one of the question choices", 400)
    }

    await sql`
      UPDATE sessions
      SET answers = COALESCE(answers, '{}'::jsonb) ||
        jsonb_build_object(${questionId}::text, ${answer}::text)
      WHERE id = ${sessionId} AND user_id = ${userId} AND status = 'in-progress'
    `

    if (session.type === "mock-exam") {
      return NextResponse.json({ saved: true })
    }

    const correctAnswer = row.correct_answer as string
    const isCorrect = answer === correctAnswer

    let rationale: string
    if (isCorrect) {
      rationale = row.rationale as string
    } else {
      const wrongRationales = row.wrong_choice_rationales as Record<string, string> | null
      const specificRationale = wrongRationales?.[answer]
      if (specificRationale) {
        rationale = specificRationale
      } else {
        const chosenText = choices.find((c) => c.key === answer)?.text ?? "selected"
        const correctText = choices.find((c) => c.key === correctAnswer)?.text ?? ""
        rationale = `Choice ${answer} ("${chosenText}") is not the best response. The correct answer is ${correctAnswer} ("${correctText}"): ${row.rationale as string}`
      }
    }

    return NextResponse.json({
      correct: isCorrect,
      correctAnswer,
      rationale,
    })
  } catch (error) {
    return handleError(error)
  }
}
