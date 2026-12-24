pipeline {
    agent  { label 'LinuxAgent' }
    environment {
        GIT_REPO_URL = 'https://github.com/testerintelligent/Payanix.git'
    }

    parameters {
        choice(
            name: 'ENVIRONMENT',
            // 'newman-dev'/'newman-prod' skip the build/deploy and only run the newman service.
            choices: ['prod', 'dev', 'newman-dev', 'newman-prod'],   // first value = default, so prod is default
            description: 'Select the deployment environment'
        )
    }

    // PROD_HOST (the production server's IP/hostname) is not stored in the repo.
    // Define it in Jenkins: Manage Jenkins > System > Global properties > Environment variables.

    stages {
        stage('Check Configuration') {
            when {
                expression { params.ENVIRONMENT in ['prod', 'newman-prod'] }
            }
            steps {
                script {
                    if (!env.PROD_HOST?.trim()) {
                        error 'PROD_HOST is not set. Add it as a Jenkins global environment variable.'
                    }
                }
            }
        }

        stage('Clone Repository') {
            steps {
                git branch: 'main', url: "${env.GIT_REPO_URL}"
            }
        }

        stage('Build and Run Containers') {
            when {
                expression { !params.ENVIRONMENT.startsWith('newman-') }
            }
            steps {
                script {
                    // Map the Jenkins choice ('dev'/'prod') to the NODE_ENV value
                    // that back-end/index.js expects ('development'/'production'),
                    // which selects .env.development or .env.production.
                    def nodeEnv = params.ENVIRONMENT == 'dev' ? 'development' : 'production'
                    echo "Deploying with NODE_ENV=${nodeEnv}"
                    sh """
                     echo "Down the docker Container" | docker compose down
                     echo "Build and up the docker Container" | NODE_ENV=${nodeEnv} docker compose up --build -d
                    """
                }
            }
        }

        stage('Run API Tests (Newman)') {
            steps {
                script {
                    // Map the Jenkins choice ('dev'/'prod'/'newman-dev'/'newman-prod') to the
                    // Postman environment file suffix, so newman uses Payanix-Local or Payanix-Remote.
                    def newmanEnv = (params.ENVIRONMENT in ['dev', 'newman-dev']) ? 'Local' : 'Remote'
                    echo "Running Newman with NEWMAN_ENV=${newmanEnv}"
                    sh """
                     echo "Running Postman collection with Newman" | NEWMAN_ENV=${newmanEnv} docker compose --profile test run --build --rm newman
                    """
                }
            }
        }

        stage('Display URL') {
            when {
                expression { !params.ENVIRONMENT.startsWith('newman-') }
            }
            steps {
                script {
                    def url = params.ENVIRONMENT == 'dev' ? '127.0.0.1:8002' : "${env.PROD_HOST}:8002"
                    echo "Traning Application is running at ${url}"
                }
            }
        }
    }
}
