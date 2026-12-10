/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import { Button, Heading, Link, Text } from 'npm:@react-email/components@0.0.22'
import { Shell, button, h1, link, small, text } from './layout.tsx'

interface SignupEmailProps {
  recipient: string
  confirmationUrl: string
}

export const SignupEmail = ({ recipient, confirmationUrl }: SignupEmailProps) => (
  <Shell preview="Confirm your email to finish setting up NewLight.">
    <Heading style={h1}>Confirm your email</Heading>
    <Text style={text}>
      Thanks for signing up for NewLight. Please confirm{' '}
      <Link href={`mailto:${recipient}`} style={link}>
        {recipient}
      </Link>{' '}
      is your email address.
    </Text>
    <Button style={button} href={confirmationUrl}>
      Confirm my email
    </Button>
    <Text style={small}>If you didn't create an account, you can ignore this email.</Text>
  </Shell>
)

export default SignupEmail
