import nodemailer from 'nodemailer'
import config from '../config'
import { logger } from './logger'

const transporter = config.smtp.host
    ? nodemailer.createTransport({
          host: config.smtp.host,
          port: config.smtp.port,
          secure: config.smtp.port === 465,
          auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
      })
    : null

export const sendMail = async (to: string, subject: string, text: string) => {
    if (!transporter) {
        // Dev fallback: never log OTPs in production.
        if (!config.is_production) logger.info(`[mail:dev] to=${to} subject="${subject}"\n${text}`)
        return
    }
    await transporter.sendMail({ from: config.smtp.from, to, subject, text })
}
