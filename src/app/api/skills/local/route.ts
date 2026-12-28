import { NextResponse } from "next/server";
import { getLocalSkills, setLocalSkillEnabled } from "@/lib/skills/local-bridge";

export async function GET() {
  const skills = await getLocalSkills();
  return NextResponse.json({
    skills,
    total: skills.length,
    enabledCount: skills.filter((s) => s.enabled).length,
    readOnlySource: true,
  });
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as { id?: string; enabled?: boolean };
    if (typeof body.id !== "string" || !body.id || typeof body.enabled !== "boolean") {
      return NextResponse.json(
        { error: "Both 'id' (string) and 'enabled' (boolean) are required." },
        { status: 400 },
      );
    }
    if (!(await getLocalSkills()).some((skill) => skill.id === body.id)) {
      return NextResponse.json({ error: "Unknown local skill" }, { status: 404 });
    }
    await setLocalSkillEnabled(body.id, body.enabled);
    const skills = await getLocalSkills();
    return NextResponse.json({
      skills,
      enabledCount: skills.filter((s) => s.enabled).length,
    });
  } catch (err) {
    return NextResponse.json({ error: "Failed to update skill state" }, { status: 500 });
  }
}
