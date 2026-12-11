package com.fortico.ronde_security;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class RondeSecurityApplication {

	public static void main(String[] args) {
		SpringApplication.run(RondeSecurityApplication.class, args);
	}

}
