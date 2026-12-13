-- One active or completed enrollment per student per course (withdrawn rows may coexist as history).
CREATE UNIQUE INDEX "enrollments_course_id_student_id_active_unique"
ON "enrollments" ("course_id", "student_id")
WHERE "status" IN ('active', 'completed');