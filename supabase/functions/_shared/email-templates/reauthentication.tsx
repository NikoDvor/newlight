/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Heading, Text } from 'npm:@react-email/components@0.0.22'
import { Shell, codeStyle, h1, small, text } from './layout.tsx'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <Shell preview="Your NewLight verification code.">
    <Heading style={h1}>Your verification code</Heading>
    <Text style={text}>Enter this code in NewLight to confirm it's you:</Text>
    <Text style={codeStyle}>{token}</Text>
    <Text style={small}>
      This code expires shortly. If you didn't ask for it, you can ignore this email.
    </Text>
  </Shell>
)

export default ReauthenticationEmail
