import bcrypt from 'bcryptjs'
import config from '../app/config'
import { prisma } from '../app/lib/prisma'

const main = async () => {
    const email = config.seed.admin_email.toLowerCase()
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
        console.log(`Super admin already exists: ${email}`)
        return
    }
    await prisma.user.create({
        data: {
            name: 'Super Admin',
            email,
            password: await bcrypt.hash(config.seed.admin_password, config.bcrypt_salt_rounds),
            role: 'SUPER_ADMIN',
            emailVerified: true,
        },
    })
    console.log(`Created super admin: ${email}`)
}

main()
    .catch((e) => {
        console.error(e)
        process.exitCode = 1
    })
    .finally(() => prisma.$disconnect())
