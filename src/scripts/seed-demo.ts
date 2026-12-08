import bcrypt from 'bcryptjs'
import config from '../app/config'
import { prisma } from '../app/lib/prisma'

const DEMO_EMAIL = (process.env.DEMO_EMAIL || 'demo@studypilot.app').toLowerCase()
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'Demo@12345'
const DEMO_AI_LIMIT = Number(process.env.DEMO_AI_LIMIT || 5)

const SAMPLE_NOTE = `Python basics

1. Hello World
The print function shows text on the screen. Example: print("Hello Python")

2. Variables
A variable stores a value. Example: age = 20, name = "Abu". Python figures out the type by itself.

3. Data types
Common types are int for whole numbers, float for decimals, str for text, bool for True or False, list for ordered collections, and dict for key and value pairs.

4. Conditions
Use if, elif and else to choose between paths. Example: if age >= 18: print("adult") else: print("minor")

5. Loops
A for loop repeats over items: for i in range(5): print(i). A while loop repeats while a condition is True.

6. Functions
A function groups reusable code. Define it with def. Example: def add(a, b): return a + b

7. Lists
Lists hold many values: fruits = ["apple", "banana"]. Use append to add an item and len to count them.

8. Dictionaries
A dictionary maps keys to values: student = {"name": "Abu", "age": 20}. Read a value with student["name"].`

const main = async () => {
  const password = await bcrypt.hash(DEMO_PASSWORD, config.bcrypt_salt_rounds)

  const existing = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } })
  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { password, dailyAiLimit: DEMO_AI_LIMIT, role: 'USER', status: 'ACTIVE', emailVerified: true, failedLoginAttempts: 0, lockedUntil: null },
    })
    console.log(`Demo user already existed, reset password and limit: ${DEMO_EMAIL}`)
    return
  }

  const user = await prisma.user.create({
    data: {
      name: 'Demo Student',
      email: DEMO_EMAIL,
      password,
      role: 'USER',
      emailVerified: true,
      dailyAiLimit: DEMO_AI_LIMIT,
    },
  })

  const subject = await prisma.subject.create({
    data: { name: 'Python Basics', description: 'Sample subject for the demo account', color: '#6366f1', userId: user.id },
  })

  await prisma.note.create({
    data: {
      title: 'Python basics (sample note)',
      sourceType: 'TEXT',
      content: SAMPLE_NOTE,
      wordCount: SAMPLE_NOTE.split(/\s+/).filter(Boolean).length,
      userId: user.id,
      subjectId: subject.id,
    },
  })

  console.log(`Created demo user with a sample note: ${DEMO_EMAIL}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())